import { DefaultSession } from "next-auth";
import type { PlanCode } from "@/lib/pricing";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      alias: string;
      bsy_id: string;
      name?: string;
      role?: string;
      profile_photo_url?: string | null;
      bio?: string | null;
      plan: PlanCode;
      isFounder: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    alias?: string;
    bsy_id?: string;
    name?: string;
    role?: string;
    profile_photo_url?: string | null;
    bio?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    alias?: string;
    bsy_id?: string;
    name?: string;
    role?: string;
    profile_photo_url?: string | null;
    bio?: string | null;
    plan?: PlanCode;
    isFounder?: boolean;
    /** Epoch ms of the last check that the account still exists. */
    accountCheckedAt?: number;
    /** The account was deleted: the token stays signed but grants nothing. */
    revoked?: boolean;
  }
}
