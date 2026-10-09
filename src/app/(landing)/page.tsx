import HeroSection from '@/components/landing/HeroSection';
import BenefitsSection from '@/components/landing/BenefitsSection';
import FeaturesSection from '@/components/landing/FeaturesSection';
import StepsSection from '@/components/landing/StepsSection';
import CTASection from '@/components/landing/CTASection';
import LandingFooter from '@/components/landing/LandingFooter';
import StructuredData from '@/components/landing/StructuredData';
import LandingRedirect from '@/components/landing/LandingRedirect';
import FAQSection from '@/components/landing/FAQSection';

export default function LandingPage() {
  return (
    <>
      <StructuredData />
      <LandingRedirect />
      <HeroSection />
      <BenefitsSection />
      <FeaturesSection />
      <StepsSection />
      <FAQSection />
      <CTASection />
      <LandingFooter />
    </>
  );
}
