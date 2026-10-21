import type { NextAuthOptions, User } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { supabaseAdmin } from "@/lib/supabase-admin";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { logger } from "@/lib/logger";
import { checkLockout, recordLoginAttempt } from "@/lib/auth-lockout";
import { getClientIp } from "@/lib/client-ip";
import { safeCompare } from "@/utils/crypto-helpers";
import { getEntitlements } from "@/lib/entitlements";

// Function to generate sequential BSYXXX alias
async function generateBeshyId() {
  // Fetch all BSY IDs and find the numeric maximum to avoid text-ordering bugs
  const { data: users } = await supabaseAdmin
    .from('users')
    .select('bsy_id')
    .ilike('bsy_id', 'BSY%');

  let maxNumber = 0;
  if (users) {
    for (const u of users) {
      const num = parseInt(u.bsy_id.replace('BSY', ''), 10);
      if (!isNaN(num) && num > maxNumber) {
        maxNumber = num;
      }
    }
  }

  // Format with leading zeros (BSY001, BSY002, etc.)
  return `BSY${(maxNumber + 1).toString().padStart(3, '0')}`;
}

const AUTHORIZE_USER_COLUMNS =
  'id, email, alias, name, bsy_id, role, profile_photo_url, bio, password_hash';
const BCRYPT_COST = 12;

interface CredentialsUserRow {
  readonly id: string;
  readonly email: string;
  readonly alias: string;
  readonly name: string | null;
  readonly bsy_id: string | null;
  readonly role: string | null;
  readonly profile_photo_url: string | null;
  readonly bio: string | null;
  readonly password_hash: string | null;
}

function isBcryptHash(hash: string): boolean {
  return hash.startsWith('$2b$') || hash.startsWith('$2a$');
}

/** Checks the password and transparently upgrades legacy SHA-256 hashes to bcrypt. */
async function verifyPassword(user: CredentialsUserRow, password: string): Promise<boolean> {
  const storedHash = user.password_hash;
  if (!storedHash) return false;

  if (isBcryptHash(storedHash)) {
    return bcrypt.compare(password, storedHash);
  }

  const sha256Hash = crypto.createHash('sha256').update(password).digest('hex');
  if (!safeCompare(storedHash, sha256Hash)) return false;

  const newHash = await bcrypt.hash(password, BCRYPT_COST);
  await supabaseAdmin.from('users').update({ password_hash: newHash }).eq('id', user.id);
  return true;
}

/**
 * Successful attempts are only an audit trail (lockout counts failures), so
 * the login response does not wait for the insert.
 */
function recordSuccessfulLoginInBackground(ip: string, email: string): void {
  recordLoginAttempt(ip, email, true).catch((err: unknown) => {
    logger.error('Error recording successful login attempt', { detail: String(err) });
  });
}

/** Same shape and fallbacks the signIn callback used to rebuild with a second query. */
function toSessionUser(user: CredentialsUserRow): User {
  return {
    id: user.id,
    email: user.email,
    alias: user.alias,
    name: user.name || `Usuario ${user.alias}`,
    bsy_id: user.bsy_id || user.alias,
    role: user.role || 'user',
    profile_photo_url: user.profile_photo_url ?? null,
    bio: user.bio ?? null,
  };
}

const ACCOUNT_RECHECK_MS = 5 * 60 * 1000;

export function isAccountCheckDue(checkedAt: number | undefined, now: number): boolean {
  return checkedAt === undefined || now - checkedAt >= ACCOUNT_RECHECK_MS;
}

async function accountStatus(userId: string): Promise<'active' | 'deleted' | 'unknown'> {
  const { data, error } = await supabaseAdmin.from('users').select('id').eq('id', userId).maybeSingle();
  if (error) {
    logger.warn('Could not verify account on session refresh', { detail: error.message });
    return 'unknown';
  }
  return data ? 'active' : 'deleted';
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code"
        }
      },
      httpOptions: {
        timeout: 10_000,
      },
    }),
    CredentialsProvider({
      name: "Email/Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const ip = getClientIp(req?.headers ?? {});

        // Lockout and user lookup are independent reads: running them together
        // saves a Supabase round-trip per login. The password is only checked
        // after the lockout verdict, so a locked account never reaches bcrypt.
        const [lockout, { data: user }] = await Promise.all([
          checkLockout(ip, credentials.email),
          supabaseAdmin
            .from('users')
            .select(AUTHORIZE_USER_COLUMNS)
            .eq('email', credentials.email)
            .single<CredentialsUserRow>(),
        ]);

        if (lockout.locked) {
          logger.warn('Login blocked by lockout', {
            ip,
            failedAttempts: lockout.failedAttempts,
            remainingSeconds: lockout.remainingSeconds,
          });
          return null;
        }

        if (!user?.password_hash || !(await verifyPassword(user, credentials.password))) {
          await recordLoginAttempt(ip, credentials.email, false);
          return null;
        }

        recordSuccessfulLoginInBackground(ip, credentials.email);

        return toSessionUser(user);
      }
    })
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!user.email) return false;

      // authorize() already loaded and verified this user; re-querying here only
      // added a Supabase round-trip to every password login.
      if (account?.provider === 'credentials') return Boolean(user.id);

      // Store the provider information
      const provider = account?.provider || 'credentials';
      const providerId = account?.providerAccountId || null;
      
      // Check if user already exists by email
      const { data: existingUser } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('email', user.email)
        .single();

      if (!existingUser) {
        // Create new user with BSYXXX ID
        const bsyId = await generateBeshyId();
        
        // Generate a proper UUID for the user rather than using Google's ID
        const userId = crypto.randomUUID();
        
        // Get name from Google profile if available
        let displayName = null;
        if (profile && 'name' in profile && profile.name) {
          displayName = profile.name;
        } else if (profile && 'given_name' in profile && profile.given_name) {
          displayName = profile.given_name;
        }
        
        const { error } = await supabaseAdmin.from('users').insert({
          id: userId,
          email: user.email,
          alias: bsyId,
          bsy_id: bsyId,
          name: displayName || `Usuario ${bsyId}`,
          provider: provider,
          provider_id: providerId,
          google_id: provider === 'google' ? providerId : null,
          last_name_update: new Date().toISOString(),
          needs_name_input: true // Flag for name input even if we have a name from Google
        });

        if (error) {
          logger.error('Error creating user', { detail: error?.message || String(error) });
          return false;
        }
        
        // Store the Supabase UUID in the NextAuth user object
        user.id = userId;
        user.alias = bsyId;
        user.bsy_id = bsyId;
        user.name = typeof displayName === 'string' ? displayName : `Usuario ${bsyId}`;
        user.role = 'user';
      } else {
        user.alias = existingUser.alias;
        user.bsy_id = existingUser.bsy_id || existingUser.alias;
        user.name = existingUser.name || `Usuario ${existingUser.alias}`;
        user.id = existingUser.id;
        user.role = existingUser.role || 'user';
        user.profile_photo_url = existingUser.profile_photo_url ?? null;
        user.bio = existingUser.bio ?? null;
        
        // Update provider information if not already set
        if (provider === 'google' && !existingUser.google_id) {
          await supabaseAdmin
            .from('users')
            .update({
              google_id: providerId,
              provider: provider,
              provider_id: providerId
            })
            .eq('id', existingUser.id);
        }
      }
      
      return true;
    },
    async session({ session, token }) {
      if (token.revoked) {
        // A deleted account keeps a signed cookie until it expires; expose no user so every
        // route answers 401 and the client treats it as signed out.
        return { ...session, user: undefined } as unknown as typeof session;
      }
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.alias = token.alias as string;
        session.user.bsy_id = token.bsy_id as string;
        session.user.name = token.name as string;
        session.user.role = token.role as string;
        session.user.profile_photo_url = (token.profile_photo_url as string | null) ?? null;
        session.user.bio = (token.bio as string | null) ?? null;
        session.user.plan = (token.plan as 'free' | 'plus' | 'pro') ?? 'free';
        session.user.isFounder = Boolean(token.isFounder);
      }
      return session;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.alias = user.alias;
        token.bsy_id = user.bsy_id;
        token.name = user.name;
        token.role = user.role;
        token.profile_photo_url = user.profile_photo_url ?? null;
        token.bio = user.bio ?? null;

        if (token.sub) {
          const entitlements = await getEntitlements(token.sub);
          token.plan = entitlements.planCode;
          token.isFounder = entitlements.isFounder;
        }
      }
      if (trigger === 'update' && session) {
        const update = session as Record<string, unknown>;
        if ('profile_photo_url' in update) {
          token.profile_photo_url = update.profile_photo_url as string | null;
        }
        if ('bio' in update) {
          token.bio = update.bio as string | null;
        }
        if ('name' in update) {
          token.name = update.name as string;
        }
        if (update.refreshEntitlements === true && token.sub) {
          const entitlements = await getEntitlements(token.sub);
          token.plan = entitlements.planCode;
          token.isFounder = entitlements.isFounder;
        }
      }
      if (user) {
        token.accountCheckedAt = Date.now();
      } else if (token.sub && !token.revoked && isAccountCheckDue(token.accountCheckedAt, Date.now())) {
        const status = await accountStatus(token.sub);
        if (status === 'deleted') token.revoked = true;
        if (status !== 'unknown') token.accountCheckedAt = Date.now();
      }
      return token;
    }
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  debug: false,
  secret: process.env.NEXTAUTH_SECRET,
}; 