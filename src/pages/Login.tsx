import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth, supabaseConfigured } from '../store';

type Mode = 'signin' | 'signup' | 'forgot';

function PasswordInput({ value, onChange, placeholder, autoComplete }: { value: string; onChange(v: string): void; placeholder: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="input !pr-10" type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} required minLength={6} />
      <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 icon-btn !w-8 !h-8" onClick={() => setShow(!show)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between bg-brand-600 text-white p-12">
        <div className="flex items-center gap-2">
          <img src="/favicon.svg" className="w-10 h-10 rounded-xl ring-2 ring-white/30" alt="" />
          <span className="text-xl font-bold">Finanças</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold leading-tight">Seu dinheiro organizado, no celular e no computador.</h1>
          <ul className="mt-6 space-y-2 text-brand-100">
            <li>✓ Contas, cartões de crédito e faturas</li>
            <li>✓ Planejamento mensal por categoria</li>
            <li>✓ Objetivos, relatórios e gráficos</li>
            <li>✓ Parcelas, despesas fixas e importação de extratos</li>
          </ul>
        </div>
        <p className="text-xs text-brand-100">Seus dados ficam protegidos e só você tem acesso.</p>
      </div>
      <div className="grid place-items-center p-6">
        <div className="w-full max-w-sm">
          <img src="/favicon.svg" className="w-16 h-16 mx-auto mb-4 md:hidden" alt="" />
          {children}
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  const { signIn, signUp, resetPassword, signInDemo } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const go = (m: Mode) => { setMode(m); setError(null); setInfo(null); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (mode === 'signup' && password !== password2) return setError('As senhas não conferem.');
    setBusy(true);
    try {
      if (mode === 'signin') {
        const err = await signIn(email, password);
        if (err) setError(err);
      } else if (mode === 'signup') {
        const r = await signUp(name, email, password);
        if (r.error) setError(r.error);
        else if (r.needsConfirmation) {
          setInfo(`Conta criada! Enviamos um link de confirmação para ${email.trim()}. Clique nele e depois entre aqui.`);
          setMode('signin');
          setPassword('');
          setPassword2('');
        }
      } else {
        const err = await resetPassword(email);
        if (err) setError(err);
        else setInfo(`Se existir uma conta com ${email.trim()}, você vai receber um link para criar uma nova senha.`);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!supabaseConfigured) {
    return (
      <Shell>
        <div className="text-center">
          <h2 className="text-2xl font-bold">Bem-vindo</h2>
          <p className="text-slate-500 mt-1 mb-6">Entre para acessar suas finanças</p>
          <div className="text-left text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 mb-3">
            O login ainda não foi configurado (faltam as variáveis <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code>). Você pode testar o app no modo demonstração: os dados ficam só neste navegador.
          </div>
          <button onClick={signInDemo} className="btn btn-primary w-full !h-12">Entrar no modo demonstração</button>
        </div>
      </Shell>
    );
  }

  const titles: Record<Mode, [string, string]> = {
    signin: ['Bem-vindo de volta', 'Entre para acessar suas finanças'],
    signup: ['Criar conta', 'Leva menos de um minuto'],
    forgot: ['Recuperar senha', 'Enviaremos um link para o seu e-mail'],
  };

  return (
    <Shell>
      <h2 className="text-2xl font-bold text-center">{titles[mode][0]}</h2>
      <p className="text-slate-500 mt-1 mb-6 text-center">{titles[mode][1]}</p>

      {mode !== 'forgot' && (
        <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-xl p-1 mb-5">
          {(['signin', 'signup'] as const).map((m) => (
            <button key={m} type="button" onClick={() => go(m)} className={`h-9 rounded-lg text-sm font-semibold cursor-pointer ${mode === m ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}>
              {m === 'signin' ? 'Entrar' : 'Criar conta'}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="space-y-3">
        {mode === 'signup' && (
          <label className="block"><span className="label">Nome</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Como quer ser chamado" autoComplete="name" required />
          </label>
        )}
        <label className="block"><span className="label">E-mail</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" autoComplete="email" required />
        </label>
        {mode !== 'forgot' && (
          <label className="block"><span className="label">Senha</span>
            <PasswordInput value={password} onChange={setPassword} placeholder={mode === 'signup' ? 'Mínimo de 6 caracteres' : 'Sua senha'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
          </label>
        )}
        {mode === 'signup' && (
          <label className="block"><span className="label">Confirmar senha</span>
            <PasswordInput value={password2} onChange={setPassword2} placeholder="Repita a senha" autoComplete="new-password" />
          </label>
        )}

        {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl p-3">{error}</p>}
        {info && <p className="text-sm text-green-700 bg-green-50 rounded-xl p-3">{info}</p>}

        <button type="submit" disabled={busy} className="btn btn-primary w-full !h-12 text-base">
          {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}
        </button>
      </form>

      <div className="text-center mt-4 text-sm">
        {mode === 'signin' && <button className="text-brand-600 font-semibold cursor-pointer" onClick={() => go('forgot')}>Esqueci minha senha</button>}
        {mode === 'forgot' && <button className="text-brand-600 font-semibold cursor-pointer" onClick={() => go('signin')}>← Voltar para o login</button>}
      </div>
    </Shell>
  );
}

/** Mostrada quando o usuário abre o link de recuperação de senha recebido por e-mail. */
export function NewPassword() {
  const { updatePassword, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== password2) return setError('As senhas não conferem.');
    setBusy(true);
    const err = await updatePassword(password);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <Shell>
      <h2 className="text-2xl font-bold text-center">Nova senha</h2>
      <p className="text-slate-500 mt-1 mb-6 text-center">Escolha uma nova senha para sua conta</p>
      <form onSubmit={submit} className="space-y-3">
        <label className="block"><span className="label">Nova senha</span>
          <PasswordInput value={password} onChange={setPassword} placeholder="Mínimo de 6 caracteres" autoComplete="new-password" />
        </label>
        <label className="block"><span className="label">Confirmar nova senha</span>
          <PasswordInput value={password2} onChange={setPassword2} placeholder="Repita a senha" autoComplete="new-password" />
        </label>
        {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl p-3">{error}</p>}
        <button type="submit" disabled={busy} className="btn btn-primary w-full !h-12 text-base">{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
      </form>
      <div className="text-center mt-4 text-sm">
        <button className="text-slate-500 cursor-pointer" onClick={signOut}>Cancelar</button>
      </div>
    </Shell>
  );
}
