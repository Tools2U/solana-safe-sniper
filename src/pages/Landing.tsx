import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Zap, 
  Shield, 
  TrendingUp, 
  Activity, 
  Eye, 
  Target,
  ArrowRight,
  CheckCircle2,
  BarChart3,
  Wallet,
  Bot
} from "lucide-react";
import { useNavigate } from "react-router-dom";

const Landing = () => {
  const navigate = useNavigate();

  const features = [
    {
      icon: Activity,
      title: "Real-Time Token Detection",
      description: "Monitor new Solana token launches on Pump.fun and Raydium the moment they deploy"
    },
    {
      icon: Bot,
      title: "Automated Sniping",
      description: "Execute trades automatically based on your risk parameters and entry conditions"
    },
    {
      icon: Eye,
      title: "Wallet Tracking",
      description: "Copy-trade successful wallets and follow smart money movements"
    },
    {
      icon: Shield,
      title: "Risk Analysis",
      description: "AI-powered risk scoring to identify honeypots and rug pulls before you trade"
    },
    {
      icon: Target,
      title: "Stop-Loss & Take-Profit",
      description: "Automated position management with customizable exit strategies"
    },
    {
      icon: BarChart3,
      title: "Position Dashboard",
      description: "Real-time P&L tracking with portfolio analytics and performance metrics"
    }
  ];

  const benefits = [
    "No coding required",
    "Millisecond execution speed",
    "Multiple snipe modes",
    "Risk-controlled trading",
    "Real-time notifications",
    "Secure wallet integration"
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        {/* Animated background */}
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-background" />
        <div className="absolute inset-0">
          <div className="absolute top-20 left-10 w-72 h-72 bg-primary/20 rounded-full blur-[100px] animate-pulse" />
          <div className="absolute bottom-20 right-10 w-96 h-96 bg-primary/10 rounded-full blur-[120px] animate-pulse" style={{ animationDelay: '1s' }} />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 py-20 md:py-32">
          {/* Navigation */}
          <nav className="flex items-center justify-between mb-16">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Zap className="w-10 h-10 text-primary" />
                <div className="absolute inset-0 blur-lg bg-primary/40" />
              </div>
              <span className="text-2xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                SolaSnipe
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Button variant="ghost" onClick={() => navigate('/auth')}>
                Sign In
              </Button>
              <Button onClick={() => navigate('/auth')} className="glow-primary">
                Get Started
              </Button>
            </div>
          </nav>

          {/* Hero Content */}
          <div className="text-center max-w-4xl mx-auto">
            <Badge variant="outline" className="mb-6 px-4 py-2 text-sm glow-border">
              <span className="animate-pulse mr-2">●</span>
              Now Live on Solana Mainnet
            </Badge>
            
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold mb-6 leading-tight">
              <span className="bg-gradient-to-r from-foreground via-foreground to-foreground/60 bg-clip-text text-transparent">
                Snipe Tokens
              </span>
              <br />
              <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                Before Anyone Else
              </span>
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
              The most advanced Solana token sniper. Detect new launches, analyze risk, 
              and execute trades automatically — all from one powerful dashboard.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
              <Button 
                size="lg" 
                onClick={() => navigate('/auth')}
                className="glow-primary px-8 py-6 text-lg"
              >
                Start Sniping Now
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button 
                size="lg" 
                variant="outline"
                className="px-8 py-6 text-lg glow-border"
              >
                Watch Demo
              </Button>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto">
              <div className="text-center">
                <p className="text-3xl md:text-4xl font-bold text-primary font-mono">50ms</p>
                <p className="text-sm text-muted-foreground">Avg. Execution</p>
              </div>
              <div className="text-center">
                <p className="text-3xl md:text-4xl font-bold text-success font-mono">24/7</p>
                <p className="text-sm text-muted-foreground">Monitoring</p>
              </div>
              <div className="text-center">
                <p className="text-3xl md:text-4xl font-bold text-primary font-mono">100+</p>
                <p className="text-sm text-muted-foreground">Daily Tokens</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <Badge variant="secondary" className="mb-4">Features</Badge>
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Everything You Need to
              <span className="text-primary"> Dominate</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Professional-grade tools designed for serious Solana traders
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <Card 
                key={index} 
                className="p-6 glow-border hover:border-primary/70 transition-all duration-300 group"
              >
                <div className="mb-4">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                    <feature.icon className="w-6 h-6 text-primary" />
                  </div>
                </div>
                <h3 className="text-lg font-bold mb-2">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 px-4 bg-card/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <Badge variant="secondary" className="mb-4">How It Works</Badge>
            <h2 className="text-3xl md:text-4xl font-bold">
              Start Trading in
              <span className="text-primary"> 3 Steps</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: "01",
                icon: Wallet,
                title: "Connect Wallet",
                description: "Link your Phantom wallet securely to enable trading"
              },
              {
                step: "02",
                icon: Target,
                title: "Configure Strategy",
                description: "Set your risk level, trade size, and snipe conditions"
              },
              {
                step: "03",
                icon: TrendingUp,
                title: "Start Sniping",
                description: "Activate monitoring and let the bot find opportunities"
              }
            ].map((item, index) => (
              <div key={index} className="relative">
                <div className="text-6xl font-bold text-primary/10 absolute -top-4 -left-2">
                  {item.step}
                </div>
                <Card className="p-6 relative glow-border">
                  <item.icon className="w-10 h-10 text-primary mb-4" />
                  <h3 className="text-xl font-bold mb-2">{item.title}</h3>
                  <p className="text-muted-foreground">{item.description}</p>
                </Card>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge variant="secondary" className="mb-4">Why SolaSnipe</Badge>
              <h2 className="text-3xl md:text-4xl font-bold mb-6">
                Built for
                <span className="text-primary"> Speed & Safety</span>
              </h2>
              <p className="text-muted-foreground mb-8">
                SolaSnipe combines lightning-fast execution with comprehensive risk analysis 
                to help you find opportunities while avoiding scams and rug pulls.
              </p>

              <div className="grid grid-cols-2 gap-4">
                {benefits.map((benefit, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
                    <span className="text-sm">{benefit}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <Card className="p-6 glow-border">
                <div className="aspect-video bg-gradient-to-br from-primary/20 to-background rounded-lg flex items-center justify-center">
                  <div className="text-center">
                    <Activity className="w-16 h-16 text-primary mx-auto mb-4 animate-pulse" />
                    <p className="text-muted-foreground">Live Dashboard Preview</p>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <Card className="p-12 glow-border bg-gradient-to-br from-primary/10 to-background">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">
              Ready to Start Sniping?
            </h2>
            <p className="text-muted-foreground mb-8 max-w-xl mx-auto">
              Join thousands of traders using SolaSnipe to catch the next 100x gem 
              before everyone else.
            </p>
            <Button 
              size="lg" 
              onClick={() => navigate('/auth')}
              className="glow-primary px-12 py-6 text-lg"
            >
              Get Started Free
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-4 border-t border-border">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            <span className="font-bold">SolaSnipe</span>
          </div>
          <p className="text-sm text-muted-foreground">
            © 2024 SolaSnipe. Trade responsibly.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
