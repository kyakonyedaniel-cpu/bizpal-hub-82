import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import Logo from '@/components/Logo';
import { BarChart3, TrendingUp, Package, Users, KeyRound, CheckCircle, MailCheck, Eye, EyeOff } from 'lucide-react';
import BusinessTypePicker from '@/components/BusinessTypePicker';
import { normalizeBusinessTypes } from '@/lib/businessTypes';

const PENDING_BUSINESS_TYPES_KEY = 'smartbiz-pending-business-types';

/** Simple password policy shared by sign-up and password reset. */
const passwordChecks = (pw: string) => ({
  length: pw.length >= 8,
  letter: /[a-zA-Z]/.test(pw),
  number: /\d/.test(pw),
  symbol: /[^a-zA-Z0-9]/.test(pw),
});
const isPasswordStrong = (pw: string) => {
  const c = passwordChecks(pw);
  return c.length && c.letter && c.number;
};
const passwordStrength = (pw: string) => Object.values(passwordChecks(pw)).filter(Boolean).length;

const PasswordInput = ({ id, value, onChange, placeholder, minLength }: {
  id: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  minLength?: number;
}) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required
        minLength={minLength}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
};

const PasswordMeter = ({ password }: { password: string }) => {
  if (!password) return null;
  const strength = passwordStrength(password);
  const colors = ['bg-destructive', 'bg-destructive', 'bg-warning', 'bg-primary', 'bg-primary'];
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className={`h-1 flex-1 rounded-full ${strength > i ? colors[strength] : 'bg-muted'}`} />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {isPasswordStrong(password) ? 'Good password ✓' : 'Use at least 8 characters with letters and numbers.'}
      </p>
    </div>
  );
};

const Auth = () => {
  const [searchParams] = useSearchParams();
  const [isLogin, setIsLogin] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'email' | 'otp' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessTypes, setBusinessTypes] = useState<string[]>([]);
  const [referralCode, setReferralCode] = useState(searchParams.get('ref') || '');
  const [loading, setLoading] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  // A password-recovery link can land here with type=recovery in the URL.
  const [recoveryMode, setRecoveryMode] = useState(() =>
    window.location.hash.includes('type=recovery') && window.location.hash.includes('access_token')
  );
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    // Don't bounce a recovery session to the dashboard: the user is here to
    // set a new password first.
    if (user && !recoveryMode) navigate('/dashboard');
  }, [user, navigate, recoveryMode]);

  // Apply business types chosen at sign-up once a session exists (email
  // confirmation may delay the first session until after the signup call).
  useEffect(() => {
    if (!user) return;
    const pending = localStorage.getItem(PENDING_BUSINESS_TYPES_KEY);
    if (!pending) return;
    let types: string[] = [];
    try { types = normalizeBusinessTypes(JSON.parse(pending)); } catch { /* ignore */ }
    localStorage.removeItem(PENDING_BUSINESS_TYPES_KEY);
    if (types.length > 0) {
      supabase.from('profiles').update({ business_types: types }).eq('user_id', user.id).then(() => {});
    }
  }, [user]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (searchParams.get('reset') === 'success') {
      toast({ title: 'Password updated!', description: 'Sign in with your new password.' });
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [searchParams, toast]);

  useEffect(() => {
    if (searchParams.get('ref')) setIsLogin(false);
  }, [searchParams]);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast({ title: 'Error', description: 'Please enter your email address.', variant: 'destructive' });
      return;
    }
    setLoading(true);
    // Send the Recovery email (it contains the 6-digit code).
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth`,
    });
    setLoading(false);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Code sent!', description: 'Check your email for the verification code.' });
      setResetStep('otp');
    }
  };

  const handleVerifyOtpAndReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 6) {
      toast({ title: 'Error', description: 'Please enter the code from the email.', variant: 'destructive' });
      return;
    }
    if (!isPasswordStrong(newPassword)) {
      toast({ title: 'Error', description: 'Use at least 8 characters with letters and numbers.', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast({ title: 'Error', description: 'Passwords do not match.', variant: 'destructive' });
      return;
    }
    setLoading(true);
    // Verify the recovery OTP first
    const { data: verifyData, error: verifyError } = await supabase.auth.verifyOtp({
      email,
      token: otp,
      type: 'recovery',
    });
    if (verifyError) {
      setLoading(false);
      toast({ title: 'Error', description: 'Invalid or expired code. Please try again.', variant: 'destructive' });
      return;
    }
    // Verifying the code normally establishes a session; make sure of it
    // before trying to change the password.
    let session = verifyData?.session;
    if (!session) {
      const { data: { session: current } } = await supabase.auth.getSession();
      session = current;
    }
    if (!session) {
      setLoading(false);
      toast({
        title: 'Session expired',
        description: 'Open the reset link from your email instead, or request a new code.',
        variant: 'destructive',
      });
      return;
    }
    // Now update password
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (updateError) {
      toast({ title: 'Error', description: updateError.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Password updated!', description: 'Sign in with your new password.' });
    setOtp('');
    setNewPassword('');
    setConfirmNewPassword('');
    setResetStep('email');
    // Back to the sign-in form.
    setIsForgotPassword(false);
    supabase.auth.signOut().catch(() => {});
  };
  const handleResendConfirmation = async () => {
    if (!email) {
      toast({ title: 'Enter your email first', variant: 'destructive' });
      return;
    }
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Confirmation email sent', description: 'Check your inbox and follow the link, then sign in.' });
    }
  };

  const handleRecoveryPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordStrong(newPassword)) {
      toast({ title: 'Weak password', description: 'Use at least 8 characters with letters and numbers.', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast({ title: 'Error', description: 'Passwords do not match.', variant: 'destructive' });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        const friendly = /session/i.test(error.message)
          ? 'Your reset session has expired. Request a new reset email and open the latest link.'
          : error.message;
        toast({ title: 'Error', description: friendly, variant: 'destructive' });
        return;
      }
      // Clear the session locally, then hard-reload to a clean sign-in URL.
      // A full navigation cannot get stuck in any recovery state, and the
      // success message is shown on the sign-in page after the reload.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      window.location.replace('/auth?reset=success');
      return;
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isLogin) {
        setNeedsConfirmation(false);
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate('/dashboard');
      } else {
        if (!isPasswordStrong(password)) {
          toast({ title: 'Weak password', description: 'Use at least 8 characters with letters and numbers.', variant: 'destructive' });
          return;
        }
        const chosenTypes = normalizeBusinessTypes(businessTypes);
        if (chosenTypes.length > 0) {
          localStorage.setItem(PENDING_BUSINESS_TYPES_KEY, JSON.stringify(chosenTypes));
        }
        const { error, data } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { business_types: chosenTypes },
          },
        });
        if (error) throw error;
        if (data.user && data.session) {
          if (businessName || chosenTypes.length > 0) {
            await supabase.from('profiles').update({
              ...(businessName ? { business_name: businessName } : {}),
              ...(chosenTypes.length > 0 ? { business_types: chosenTypes } : {}),
            }).eq('user_id', data.user.id);
          }
          if (referralCode.trim()) {
            const { data: referrerProfile } = await supabase
              .from('profiles')
              .select('user_id')
              .eq('referral_code', referralCode.trim().toUpperCase())
              .single();
            
            if (referrerProfile) {
              await supabase.from('referrals').insert({
                referrer_user_id: referrerProfile.user_id,
                referred_user_id: data.user.id,
                referral_code: referralCode.trim().toUpperCase(),
                reward_status: 'pending',
              });
            }
          }
        }
        if (data.session) {
          toast({ title: 'Account created!', description: 'Welcome to SmartBiz Manager!' });
          navigate('/dashboard');
        } else {
          // Email confirmation is required before the first sign-in,
          // like a TikTok/Facebook activation email.
          setAwaitingConfirmation(true);
        }
      }
    } catch (error: any) {
      const message = error?.message || 'Something went wrong';
      if (/confirm/i.test(message)) {
        setNeedsConfirmation(true);
        toast({ title: 'Email not confirmed', description: 'Check your inbox for the confirmation link, then sign in.', variant: 'destructive' });
      } else {
        toast({ title: 'Error', description: message, variant: 'destructive' });
      }
    } finally {
      setLoading(false);
    }
  };

  const features = [
    { icon: BarChart3, label: 'Sales Tracking' },
    { icon: Package, label: 'Inventory' },
    { icon: TrendingUp, label: 'Expenses' },
    { icon: Users, label: 'Customers' },
  ];

  const renderAwaitingConfirmation = () => (
    <div className="space-y-4 text-center">
      <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
        <MailCheck className="h-6 w-6 text-primary" />
      </div>
      <h3 className="font-heading font-semibold text-lg">Confirm your email</h3>
      <p className="text-sm text-muted-foreground">
        We sent an activation link to <strong>{email}</strong>. Open it to activate your account, then sign in.
      </p>
      <p className="text-xs text-muted-foreground">Nothing in your inbox? Check spam, or resend below.</p>
      <Button className="w-full" onClick={handleResendConfirmation} disabled={loading}>
        Resend activation email
      </Button>
      <Button variant="ghost" className="w-full" onClick={() => setAwaitingConfirmation(false)}>
        Back to sign in
      </Button>
    </div>
  );

  const renderForgotPassword = () => {
    if (resetStep === 'done') {
      return (
        <div className="space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <CheckCircle className="h-6 w-6 text-primary" />
          </div>
          <h3 className="font-heading font-semibold text-lg">Password Updated!</h3>
          <p className="text-sm text-muted-foreground">Your password has been reset successfully.</p>
          <Button className="w-full" onClick={() => { setIsForgotPassword(false); setResetStep('email'); setOtp(''); setNewPassword(''); setConfirmNewPassword(''); }}>
            Sign In
          </Button>
        </div>
      );
    }

    if (resetStep === 'otp') {
      return (
        <form onSubmit={handleVerifyOtpAndReset} className="space-y-4">
          <div className="text-center mb-2">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
              <KeyRound className="h-6 w-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">Enter the code sent to <strong>{email}</strong></p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="otp">Verification Code</Label>
            <Input id="otp" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder="123456" maxLength={10} required className="text-center text-lg tracking-widest" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="newPassword">New Password</Label>
            <PasswordInput id="newPassword" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" minLength={8} />
            <PasswordMeter password={newPassword} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmNewPassword">Confirm New Password</Label>
            <PasswordInput id="confirmNewPassword" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder="••••••••" minLength={6} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Verifying...' : 'Reset Password'}
          </Button>
          <div className="text-center">
            <button type="button" onClick={() => { setResetStep('email'); setOtp(''); }} className="text-sm text-muted-foreground hover:text-primary transition-colors">
              Resend code
            </button>
          </div>
        </form>
      );
    }

    return (
      <form onSubmit={handleForgotPassword} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="resetEmail">Email</Label>
          <Input id="resetEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Sending...' : 'Send Verification Code'}
        </Button>
        <div className="text-center">
          <button type="button" onClick={() => { setIsForgotPassword(false); setResetStep('email'); }} className="text-sm text-muted-foreground hover:text-primary transition-colors">
            Back to Sign In
          </button>
        </div>
      </form>
    );
  };

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex lg:w-1/2 bg-sidebar flex-col justify-between p-12">
        <div>
          <div className="flex items-center gap-3">
            <Logo className="h-10 w-10" />
            <h1 className="text-3xl font-heading font-bold text-sidebar-primary-foreground">
              <span className="text-sidebar-primary">Smart</span>Biz Manager
            </h1>
          </div>
          <p className="mt-3 text-sidebar-foreground/70">Your business, simplified.</p>
        </div>
        <div className="space-y-6">
          <h2 className="text-2xl font-heading font-semibold text-sidebar-primary-foreground">
            Everything you need to run your business
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {features.map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-3 bg-sidebar-accent rounded-lg p-4">
                <Icon className="h-5 w-5 text-sidebar-primary" />
                <span className="text-sidebar-foreground text-sm font-medium">{label}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="text-sidebar-foreground/50 text-sm">© 2026 SmartBiz Manager</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <Card className="w-full max-w-md border-border/50 shadow-lg">
          <CardHeader className="text-center">
            <div className="lg:hidden mb-4 flex items-center justify-center gap-2">
              <Logo className="h-8 w-8" />
              <h1 className="text-3xl font-bold tracking-tight">
                <span className="text-primary">Smart</span>Biz
              </h1>
            </div>
            <CardTitle className="text-2xl font-heading">
              {recoveryMode ? 'Set a new password' : awaitingConfirmation ? 'Check your inbox' : isForgotPassword ? 'Reset Password' : isLogin ? 'Welcome back' : 'Create your account'}
            </CardTitle>
            <CardDescription>
              {recoveryMode
                ? 'Choose a strong password you will remember'
                : awaitingConfirmation
                  ? 'One click and your account is active'
                  : isForgotPassword
                    ? (resetStep === 'otp' ? 'Verify your identity and set a new password' : 'Enter your email to receive a verification code')
                    : isLogin ? 'Sign in to your dashboard' : 'Start managing your business today'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recoveryMode ? (
              <form onSubmit={handleRecoveryPassword} className="space-y-4">
                <p className="text-center text-sm text-muted-foreground">Choose a new password for your account.</p>
                <div className="space-y-2">
                  <Label htmlFor="recoveryNewPassword">New Password</Label>
                  <PasswordInput id="recoveryNewPassword" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" minLength={8} />
                  <PasswordMeter password={newPassword} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="recoveryConfirmPassword">Confirm New Password</Label>
                  <PasswordInput id="recoveryConfirmPassword" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder="••••••••" minLength={8} />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Saving...' : 'Set New Password'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-muted-foreground"
                  onClick={() => {
                    window.history.replaceState(null, '', window.location.pathname);
                    setRecoveryMode(false);
                  }}
                >
                  Back to sign in
                </Button>
              </form>
            ) : awaitingConfirmation ? renderAwaitingConfirmation() : isForgotPassword ? renderForgotPassword() : (
              <>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {!isLogin && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="businessName">Business Name</Label>
                        <Input id="businessName" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="My Business" />
                      </div>
                      <div className="space-y-2">
                        <Label>Business Type <span className="font-normal text-muted-foreground">(optional — pick all that apply)</span></Label>
                        <BusinessTypePicker value={businessTypes} onChange={setBusinessTypes} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="referralCode">Referral Code {searchParams.get('ref') ? '' : '(optional)'}</Label>
                        <Input
                          id="referralCode"
                          value={referralCode}
                          onChange={(e) => setReferralCode(e.target.value)}
                          placeholder="Enter referral code"
                          className="uppercase"
                          readOnly={!!searchParams.get('ref')}
                        />
                        {searchParams.get('ref') && (
                          <p className="text-xs text-primary">🎉 Referral code applied! You'll both get rewards.</p>
                        )}
                      </div>
                    </>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      {isLogin && (
                        <button type="button" onClick={() => { setIsForgotPassword(true); setResetStep('email'); }} className="text-xs text-primary hover:underline">
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <PasswordInput id="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" minLength={isLogin ? 6 : 8} />
                    {!isLogin && <PasswordMeter password={password} />}
                  </div>
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? 'Loading...' : isLogin ? 'Sign In' : 'Create Account'}
                  </Button>
                </form>
                {needsConfirmation && (
                  <div className="mt-4 text-center">
                    <button type="button" onClick={handleResendConfirmation} className="text-xs text-primary hover:underline">
                      Resend confirmation email
                    </button>
                  </div>
                )}
                <div className="mt-6 text-center">
                  <button onClick={() => setIsLogin(!isLogin)} className="text-sm text-muted-foreground hover:text-primary transition-colors">
                    {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
                  </button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Auth;
