import { useState, useEffect, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { trpc } from '@/providers/trpc';
import { COLORS } from '@/data/colors';

type Mode = 'login' | 'register';
type LoginMethod = 'password' | 'code';

const inputCls =
  'w-full rounded-2xl border border-[#e5e5dc] bg-white px-4 py-3.5 text-[14px] text-[#3b3b3e] outline-none transition placeholder:text-[#bbb] focus:border-[#3b3b3e]';
const btnCls =
  'flex w-full items-center justify-center gap-2 rounded-[20px] bg-[#3b3b3e] py-4 text-[15px] font-bold text-white shadow-float disabled:opacity-40';
const tabCls = (active: boolean) =>
  `flex-1 py-2.5 text-center text-[14px] font-bold transition ${
    active ? 'text-[#3b3b3e]' : 'text-[#bbb]'
  }`;

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const utils = trpc.useUtils();

  // 验证码发送倒计时
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const onAuthSuccess = async () => {
    await utils.invalidate();
  };

  const sendCodeMutation = trpc.auth.sendCode.useMutation({
    onSuccess: () => {
      setCooldown(60);
      toast.success('验证码已发送，请查收邮件');
    },
    onError: (err) => toast.error(err.message),
  });

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: onAuthSuccess,
    onError: (err) => toast.error(err.message),
  });

  const loginWithCodeMutation = trpc.auth.loginWithCode.useMutation({
    onSuccess: onAuthSuccess,
    onError: (err) => toast.error(err.message),
  });

  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: onAuthSuccess,
    onError: (err) => toast.error(err.message),
  });

  const handleSendCode = () => {
    if (!email) return toast.error('请输入邮箱');
    sendCodeMutation.mutate({ email });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email) return toast.error('请输入邮箱');

    if (mode === 'register') {
      if (!code) return toast.error('请输入验证码');
      if (password.length < 6) return toast.error('密码至少 6 位');
      registerMutation.mutate({ email, code, password, name: name || undefined });
    } else if (loginMethod === 'password') {
      if (!password) return toast.error('请输入密码');
      loginMutation.mutate({ email, password });
    } else {
      if (!code) return toast.error('请输入验证码');
      loginWithCodeMutation.mutate({ email, code });
    }
  };

  const isLoading =
    sendCodeMutation.isPending ||
    loginMutation.isPending ||
    loginWithCodeMutation.isPending ||
    registerMutation.isPending;

  return (
    <div className="flex h-full flex-col bg-[#f8f8f0] px-8">
      {/* Logo 区 */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mt-20 flex flex-col items-center"
      >
        <img src="/logo.png" alt="Color Catch" className="h-20 w-20 rounded-[26px] object-cover shadow-float" />
        <h1 className="mt-5 font-round text-[26px] font-bold text-[#3b3b3e]">Color Catch</h1>
        <p className="mt-1.5 text-[12px] font-medium text-[#9d9da2]">抓住生活里的小颜色</p>
      </motion.div>

      {/* 十二色点点装饰 */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3, duration: 0.6 }}
        className="mt-8 flex justify-center gap-2"
      >
        {COLORS.map((c, i) => (
          <motion.span
            key={c.id}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.12 }}
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: c.hex }}
          />
        ))}
      </motion.div>

      {/* 登录/注册 表单 */}
      <motion.form
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="mt-8 flex flex-col"
      >
        {/* Tab 切换 */}
        <div className="mb-5 flex items-center gap-1 rounded-2xl bg-[#efefe8] p-1">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={tabCls(mode === 'login')}
          >
            登录
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={tabCls(mode === 'register')}
          >
            注册
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {/* 邮箱 */}
          <input
            type="email"
            placeholder="邮箱"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputCls}
            autoComplete="email"
          />

          {/* 验证码（注册 & 验证码登录时显示） */}
          {(mode === 'register' || (mode === 'login' && loginMethod === 'code')) && (
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                placeholder="验证码"
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className={inputCls}
              />
              <button
                type="button"
                onClick={handleSendCode}
                disabled={cooldown > 0 || sendCodeMutation.isPending}
                className="shrink-0 rounded-2xl border border-[#e5e5dc] bg-white px-4 text-[13px] font-bold text-[#3b3b3e] disabled:opacity-40"
              >
                {cooldown > 0 ? `${cooldown}s` : '发送'}
              </button>
            </div>
          )}

          {/* 密码（注册 & 密码登录时显示） */}
          <AnimatePresence mode="wait">
            {(mode === 'register' || (mode === 'login' && loginMethod === 'password')) && (
              <motion.input
                key="password"
                type="password"
                placeholder={mode === 'register' ? '设置密码（至少 6 位）' : '密码'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCls}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              />
            )}
          </AnimatePresence>

          {/* 昵称（仅注册） */}
          {mode === 'register' && (
            <input
              type="text"
              placeholder="昵称（可选）"
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
            />
          )}
        </div>

        {/* 提交按钮 */}
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="submit"
          disabled={isLoading}
          className={`mt-5 ${btnCls}`}
        >
          {isLoading ? '请稍候…' : mode === 'register' ? '注册并登录' : '登录'}
        </motion.button>

        {/* 登录方式切换（仅登录模式） */}
        {mode === 'login' && (
          <button
            type="button"
            onClick={() => {
              setLoginMethod((m) => (m === 'password' ? 'code' : 'password'));
              setCode('');
              setPassword('');
            }}
            className="mt-4 text-center text-[12px] font-medium text-[#9d9da2]"
          >
            {loginMethod === 'password' ? '验证码登录 →' : '← 密码登录'}
          </button>
        )}
      </motion.form>

      <p className="mt-auto pb-8 text-center text-[10px] leading-relaxed text-[#b4a88e]">
        登录即代表同意《用户协议》和《隐私政策》
      </p>
    </div>
  );
}
