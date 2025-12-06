import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Zap } from "lucide-react";
import { Link } from "react-router-dom";

const Terms = () => {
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
          <h1 className="text-3xl font-bold">Terms of Service</h1>
        </div>

        <Card className="p-6 glow-border space-y-6">
          <section>
            <h2 className="text-xl font-bold mb-3">1. Acceptance of Terms</h2>
            <p className="text-muted-foreground">
              By using SolaSnipe, you agree to these terms. SolaSnipe is a tool for token monitoring 
              and trading assistance on the Solana blockchain.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">2. Risk Disclosure</h2>
            <p className="text-muted-foreground">
              Trading cryptocurrencies involves substantial risk of loss. You acknowledge that:
            </p>
            <ul className="list-disc list-inside text-muted-foreground mt-2 space-y-1">
              <li>Token values can fluctuate dramatically</li>
              <li>Past performance does not guarantee future results</li>
              <li>You may lose your entire investment</li>
              <li>SolaSnipe does not provide financial advice</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">3. User Responsibilities</h2>
            <p className="text-muted-foreground">
              You are solely responsible for your trading decisions. SolaSnipe provides tools 
              and information, but does not guarantee profitability or accuracy.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">4. Prohibited Uses</h2>
            <p className="text-muted-foreground">
              You may not use SolaSnipe for market manipulation, fraud, or any illegal activity.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">5. Limitation of Liability</h2>
            <p className="text-muted-foreground">
              SolaSnipe is provided "as is" without warranties. We are not liable for any 
              losses incurred through use of our platform.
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

export default Terms;
