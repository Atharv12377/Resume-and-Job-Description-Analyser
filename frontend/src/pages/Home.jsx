import Hero from '../components/Hero';
import Features from '../components/Features';
import HowItWorks from '../components/HowItWorks';
import CTA from '../components/CTA';

export default function Home() {
  return (
    <div className="flex flex-col w-full bg-white">
      <Hero />
      <Features />
      <HowItWorks />
      <CTA />
    </div>
  );
}
