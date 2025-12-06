import { Card } from "@/components/ui/card";
import { ArrowLeft, Zap } from "lucide-react";
import { Link } from "react-router-dom";

const Privacy = () => {
  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        <Link 
          to="/" 
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>

        <div className="flex items-center gap-3 mb-8">
          <Zap className="w-8 h-8 text-primary" />
          <h1 className="text-3xl font-bold">Privacy Policy</h1>
        </div>

        <Card className="p-6 glow-border space-y-6">
          <section>
            <h2 className="text-xl font-bold mb-3">1. Information We Collect</h2>
            <p className="text-muted-foreground">
              SolaSnipe collects minimal information necessary to provide our services:
            </p>
            <ul className="list-disc list-inside text-muted-foreground mt-2 space-y-1">
              <li>Email address (for account authentication)</li>
              <li>Wallet addresses you choose to track</li>
              <li>Trading configuration preferences</li>
              <li>Trade history and activity logs</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">2. How We Use Your Information</h2>
            <p className="text-muted-foreground">
              We use your information solely to provide and improve our services. 
              We do not sell your personal data to third parties.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">3. Data Security</h2>
            <p className="text-muted-foreground">
              We implement industry-standard security measures including encryption 
              and secure authentication. Your wallet private keys are never stored 
              on our servers.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">4. Blockchain Data</h2>
            <p className="text-muted-foreground">
              SolaSnipe accesses publicly available blockchain data. Transactions 
              you execute are recorded on the Solana blockchain and are publicly visible.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">5. Your Rights</h2>
            <p className="text-muted-foreground">
              You can request deletion of your account and associated data at any time 
              by contacting us or through your account settings.
            </p>
          </section>

          <p className="text-sm text-muted-foreground pt-4 border-t border-border">
            Last updated: December 2025
          </p>
        </Card>
      </div>
    </div>
  );
};

export default Privacy;
