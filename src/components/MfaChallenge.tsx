import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ShieldCheck } from 'lucide-react';

/**
 * Shown instead of the app when the account has 2FA enabled and the
 * session is only at aal1 (password entered, code not yet).
 */
const MfaChallenge = () => {
  const [factorId, setFactorId] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      const factor = data?.totp?.find(f => f.status === 'verified');
      if (factor) setFactorId(factor.id);
    });
  }, []);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    setVerifying(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setVerifying(false);
    if (error) {
      toast({ title: 'Invalid code', description: error.message, variant: 'destructive' });
      setCode('');
      return;
    }
    // Success: onAuthStateChange fires with the upgraded session.
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="font-heading text-2xl">Two-factor check</CardTitle>
          <CardDescription>Enter the 6-digit code from your authenticator app to continue.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={verify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mfa-code">Authentication code</Label>
              <Input
                id="mfa-code"
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                maxLength={6}
                inputMode="numeric"
                autoFocus
                className="text-center text-lg tracking-[0.5em]"
              />
            </div>
            <Button type="submit" className="w-full" disabled={verifying || code.length < 6 || !factorId}>
              {verifying ? 'Verifying...' : 'Verify'}
            </Button>
            <Button type="button" variant="ghost" className="w-full text-muted-foreground" onClick={() => supabase.auth.signOut()}>
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default MfaChallenge;
