import { useEffect, useMemo, useRef, useState, memo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, MessageCircle, Swords, UserPlus, Send, Crown, Flame, LayoutGrid, ImagePlus, Landmark, X, Search, Trophy, ChevronDown } from 'lucide-react';
import { Tabs, Modal, Button, Card, Drawer, Input, Progress, Notification } from 'animal-island-ui';
import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp';
import PhotoArt from '@/components/PhotoArt';
import ColorBallView, { type BallColorWeight } from '@/components/ColorBallView';
import AnimalCarePanel from '@/components/AnimalCarePanel';
import BattleArena from '@/components/BattleArena';
import BingoActivity from '@/components/BingoActivity';
import BeijingActivity from '@/components/BeijingActivity';
import { getColor, COLORS } from '@/data/colors';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { useProfileModal } from '@/providers/ProfileModalProvider';
import { usePhotos } from '@/hooks/usePhotos';
import { compressImageFile } from '@/lib/imageFile';

const MEDALS = ['🥇', '🥈', '🥉'];

/** input-otp 单格：数字 / 伪光标 / 空 */
function OtpSlot({ char, hasFakeCaret }: { char?: string; hasFakeCaret?: boolean }) {
  return (
    <div className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[#e8e2ce] bg-[#fdfbf2] font-round text-[15px] font-semibold text-[#3b3b3e]">
      {char ?? (hasFakeCaret ? <motion.span animate={{ opacity: [1, 0] }} transition={{ repeat: Infinity, duration: 0.8 }} className="h-4 w-0.5 bg-[#3b3b3e]" /> : null)}
    </div>
  );
}

/** 紧凑好友行（memo 优化大量好友时的重渲染） */
const FriendRow = memo(function FriendRow({
  name,
  avatar,
  userId,
  total,
  colorKinds,
  todayColors,
  streak,
  isMe,
  activeBattle,
  onPk,
  onOpenProfile,
}: {
  name: string;
  avatar: string | null;
  userId: number;
  total: number;
  colorKinds: number;
  todayColors: number;
  streak: number;
  isMe?: boolean;
  activeBattle: boolean;
  onPk: () => void;
  onOpenProfile: (id: number) => void;
}) {
  const dots = COLORS.slice(name.length % 3, name.length % 3 + Math.max(todayColors, 1)).slice(0, 5);
  return (
    <div className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 ${isMe ? 'bg-[#eef4e8] ring-1 ring-[#8ac68a]' : 'bg-white/60'}`}>
      <Avatar name={name} emoji={avatar} size="h-9 w-9 text-base" userId={userId} onOpenProfile={onOpenProfile} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <p className="truncate font-round text-[12px] font-semibold">{name}{isMe && <span className="ml-1 text-[9px] font-bold text-[#6b8a5b]">我</span>}</p>
          <span className="flex shrink-0 -space-x-1">
            {dots.map((c) => (
              <span key={c.id} className="h-2 w-2 rounded-full ring-1 ring-white" style={{ background: c.hex }} />
            ))}
          </span>
        </div>
        <p className="mt-0.5 whitespace-nowrap text-[9px] font-medium opacity-60">
          📷 {total} · 🎨 {colorKinds} 色 · 🔥 {streak}
        </p>
      </div>
      {!isMe && (
        <Button size="small" icon={<Swords size={11} />} onClick={onPk}>
          {activeBattle ? '战场' : 'PK'}
        </Button>
      )}
    </div>
  );
});

/** 伙伴数据（云端真实统计） */
interface Partner {
  id: number;
  name: string;
  avatar: string | null;
  isDemo: boolean;
  todayColors: number;
  colorKinds: number;
  total: number;
  streak: number;
}

/** 时间显示：今天显示时分，更早显示月日 */
function fmtTime(d: Date): string {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return `${p(d.getHours())}:${p(d.getMinutes())}`;
  return `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 头像：图片 URL / 本地路径 / emoji / 名字首字。传入 userId 则可点击查看主页 */
function Avatar({ name, emoji, size = 'h-8 w-8 text-sm', userId, onOpenProfile }: { name: string; emoji: string | null; size?: string; userId?: number; onOpenProfile?: (id: number) => void }) {
  const inner = emoji && (emoji.startsWith('http') || emoji.startsWith('/')) ? (
    <img src={emoji} alt={name} className={`${size} shrink-0 rounded-full object-contain`} />
  ) : (
    <span className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-white/80 font-semibold text-[#3b3b3e]`}>
      {emoji ?? name.slice(0, 1)}
    </span>
  );
  if (userId !== undefined && onOpenProfile) {
    return (
      <motion.button
        whileTap={{ scale: 0.88 }}
        onClick={(e) => { e.stopPropagation(); onOpenProfile(userId); }}
        className="shrink-0 rounded-full active:opacity-80"
        aria-label={`查看 ${name} 的主页`}
      >
        {inner}
      </motion.button>
    );
  }
  return inner;
}

export default function PartnerPage() {
  const { user } = useAuth();
  const showWalkers = user?.showWalkers ?? true;
  const defaultRanking = user?.defaultRanking ?? 'global';
  const { openProfile } = useProfileModal();

  /* 排行榜 Tab：全服 / 好友，默认值跟随用户设置 */
  const [rankingTab, setRankingTab] = useState<'global' | 'friends'>(defaultRanking);

  const [addOpen, setAddOpen] = useState(false);

  const [arenaId, setArenaId] = useState<number | null>(null); // 打开的 PK 战场
  const [arenaDismissed, setArenaDismissed] = useState<number | null>(null); // 最小化过的战场（不再自动弹）
  const [vipOpen, setVipOpen] = useState(false);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishColor, setPublishColor] = useState(COLORS[0].id);
  const [publishText, setPublishText] = useState('');
  const [commentFor, setCommentFor] = useState<{ id: number; authorName: string } | null>(null);
  const [commentText, setCommentText] = useState('');
  const [bingoOpen, setBingoOpen] = useState(false);
  const [beijingOpen, setBeijingOpen] = useState(false);
  const [publishImage, setPublishImage] = useState<string | null>(null);
  const [searchCode, setSearchCode] = useState('');
  const [searchedCode, setSearchedCode] = useState('');
  const [rankingOpen, setRankingOpen] = useState(false); // 查看榜单弹窗
  const [friendQuery, setFriendQuery] = useState(''); // 好友列表本地搜索
  const [candidatesOpen, setCandidatesOpen] = useState(false); // 可能认识的人折叠
  const fileRef = useRef<HTMLInputElement>(null);

  /* ---------- 社区（云端） ---------- */
  const utils = trpc.useUtils();
  const feedQuery = trpc.community.feed.useQuery();
  const posts = useMemo(() => feedQuery.data ?? [], [feedQuery.data]);
  const bingoQuery = trpc.bingo.current.useQuery();
  const beijingQuery = trpc.event.beijingStatus.useQuery();

  const invalidateCommunity = () => utils.community.feed.invalidate();

  const createPost = trpc.community.create.useMutation({
    onSuccess: invalidateCommunity,
  });
  const toggleLikeMut = trpc.community.toggleLike.useMutation({
    onSuccess: invalidateCommunity,
  });
  const commentsQuery = trpc.community.comments.useQuery(
    { postId: commentFor?.id ?? 0 },
    { enabled: commentFor !== null },
  );
  const addCommentMut = trpc.community.addComment.useMutation({
    onSuccess: () => {
      utils.community.comments.invalidate({ postId: commentFor?.id ?? 0 });
      invalidateCommunity();
    },
  });

  /** 九宫格进度（用于入口卡） */
  const bingoFilled = useMemo(() => {
    const cells = bingoQuery.data?.cells;
    if (!cells) return 0;
    return cells.filter((c) => c.photoId !== null).length;
  }, [bingoQuery.data]);

  /* ---------- 好友（云端） ---------- */
  const overviewQuery = trpc.friends.overview.useQuery();
  const overview = overviewQuery.data ?? null;
  const friends: Partner[] = overview?.friends ?? [];
  const candidates: Partner[] = overview?.candidates ?? [];

  const addFriendMut = trpc.friends.sendRequest.useMutation({
    onSuccess: (res) => {
      utils.friends.overview.invalidate();
      utils.friends.requests.invalidate();
      if (res.status === 'pending') {
        Notification.success({ message: '申请已发送，等对方通过吧 💌', position: 'top' });
      } else if (res.status === 'accepted') {
        Notification.success({ message: '对方也想加你，直接成为好友啦 🎉', position: 'top' });
      } else if (res.status === 'already') {
        Notification.info({ message: '你们已经是好友了', position: 'top' });
      }
    },
  });
  const requestsQuery = trpc.friends.requests.useQuery();
  const incoming = requestsQuery.data?.incoming ?? [];
  const outgoing = requestsQuery.data?.outgoing ?? [];
  const acceptMut = trpc.friends.accept.useMutation({
    onSuccess: () => {
      utils.friends.overview.invalidate();
      utils.friends.requests.invalidate();
      Notification.success({ message: '已通过，一起去散步吧 🐾', position: 'top' });
    },
  });
  const rejectMut = trpc.friends.reject.useMutation({
    onSuccess: () => utils.friends.requests.invalidate(),
  });
  /* ---------- 双人实时 PK（轮询同步双方状态） ---------- */
  const battleQuery = trpc.battle.current.useQuery(undefined, { refetchInterval: 8000 });
  const currentBattle = battleQuery.data ?? null;
  const activeBattle = currentBattle?.status === 'active' ? currentBattle : null;
  const incomingBattle = currentBattle?.status === 'pending' && currentBattle.role === 'invitee' ? currentBattle : null;
  const outgoingBattle = currentBattle?.status === 'pending' && currentBattle.role === 'inviter' ? currentBattle : null;

  /* 按 ID 搜索用户：OTP 满 6 位自动触发搜索，不足则清空结果 */
  const searchQuery = trpc.friends.search.useQuery(
    { code: searchedCode },
    { enabled: searchedCode.length === 6 },
  );
  useEffect(() => {
    setSearchedCode(searchCode.length === 6 ? searchCode : '');
  }, [searchCode]);

  /* 我的照片（用于发帖配图） */
  const { photos: myPhotos } = usePhotos();
  const photoChoices = myPhotos.filter((p) => p.image).slice(0, 12);


  /* ---------- 好友榜 ---------- */
  const ranking = useMemo(() => {
    if (!overview) return [];
    const rows = [
      { id: overview.me.id, name: overview.me.name, avatar: overview.me.avatar, todayColors: overview.me.todayColors, streak: overview.me.streak, total: overview.me.total, colorKinds: overview.me.colorKinds, isMe: true },
      ...friends.map((f) => ({ id: f.id, name: f.name, avatar: f.avatar, todayColors: f.todayColors, streak: f.streak, total: f.total, colorKinds: f.colorKinds, isMe: false })),
    ];
    return rows.sort((a, b) => b.todayColors - a.todayColors);
  }, [overview, friends]);

  /* ---------- 全服榜（云端，仅切到全服 Tab 时拉取） ---------- */
  const globalRankingQuery = trpc.friends.globalRanking.useQuery(undefined, {
    enabled: rankingTab === 'global',
  });
  const globalRanking = useMemo(() => {
    const data = globalRankingQuery.data;
    if (!data) return [];
    return data.top.map((r) => ({
      ...r,
      isMe: r.id === (overview?.me.id ?? -1),
    }));
  }, [globalRankingQuery.data, overview?.me.id]);
  const globalMyRank = globalRankingQuery.data?.myRank ?? null;
  const globalTotalUsers = globalRankingQuery.data?.totalUsers ?? 0;

  /** 当前 Tab 使用的榜单数据 */
  const activeRanking = rankingTab === 'global' ? globalRanking : ranking;
  const maxColors = Math.max(activeRanking[0]?.todayColors ?? 5, 1);

  /** 好友列表本地搜索（按名字过滤，性能：useMemo 避免每次渲染重算） */
  const filteredFriends = useMemo(() => {
    const q = friendQuery.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => f.name.toLowerCase().includes(q));
  }, [friends, friendQuery]);

  /** 榜单前 20 名（领奖台取前 3，完整榜单取前 20） */
  const topRanking = useMemo(() => activeRanking.slice(0, 20), [activeRanking]);
  const podium = useMemo(() => activeRanking.slice(0, 3), [activeRanking]);

  const dotsOf = (name: string, count: number) => {
    const offset = name.length * 3;
    return COLORS.slice(offset % 3, offset % 3 + count + 2).slice(0, Math.max(count, 1));
  };

  /* ---------- PK：一起开始 → 双人地图 → 手动结束 ---------- */
  const inviteMut = trpc.battle.invite.useMutation({
    onSuccess: (res) => {
      utils.battle.current.invalidate();
      if (res.outcome === 'invited') {
        Notification.success({ message: '挑战书已送达 ⚔️ 对方接受后一起开跑', position: 'top' });
      } else if (res.battleStatus === 'active') {
        setArenaDismissed(null);
        setArenaId(res.battleId);
      } else if (res.invitedByMe) {
        Notification.info({ message: '挑战已发出，等对方应战吧', position: 'top' });
      }
    },
    onError: (e) => Notification.warning({ message: e.message, position: 'top' }),
  });
  const respondMut = trpc.battle.respond.useMutation({
    onSuccess: (res) => {
      utils.battle.current.invalidate();
      if (res.outcome === 'active') {
        setArenaDismissed(null);
        setArenaId(res.battleId);
      }
    },
  });
  const cancelBattleMut = trpc.battle.cancel.useMutation({
    onSuccess: () => utils.battle.current.invalidate(),
  });

  /** 好友卡 PK 按钮：无挑战→发起；进行中→进战场 */
  const pkAction = (f: Partner) => {
    if (activeBattle) {
      setArenaDismissed(null);
      setArenaId(activeBattle.battleId);
      return;
    }
    if (outgoingBattle) {
      Notification.info({ message: '已有发出的挑战，等对方应战吧', position: 'top' });
      return;
    }
    if (incomingBattle) {
      Notification.info({ message: '先回应收到的挑战吧', position: 'top' });
      return;
    }
    inviteMut.mutate({ friendId: f.id });
  };

  /* 对方接受的那一刻，双方自动进入双人战场 */
  useEffect(() => {
    if (activeBattle && arenaDismissed !== activeBattle.battleId && arenaId === null) {
      setArenaId(activeBattle.battleId);
    }
  }, [activeBattle?.battleId]);

  /* ---------- 社区操作 ---------- */
  const toggleLike = (id: number) => toggleLikeMut.mutate({ postId: id });

  const publish = () => {
    if (!publishText.trim()) {
      Notification.warning({ message: '写点什么再发布吧', position: 'top' });
      return;
    }
    createPost.mutate({
      colorId: publishColor,
      text: publishText.trim(),
      seed: Math.floor(Math.random() * 900) + 100,
      image: publishImage ?? undefined,
    });
    setPublishOpen(false);
    setPublishText('');
    setPublishImage(null);
    Notification.success({ message: '已发布到社区 🌿', position: 'top' });
  };

  const pickUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPublishImage(dataUrl);
    } catch {
      Notification.warning({ message: '图片读取失败，换一张试试', position: 'top' });
    }
  };

  const sendComment = () => {
    if (!commentText.trim() || !commentFor) return;
    addCommentMut.mutate({ postId: commentFor.id, text: commentText.trim() });
    setCommentText('');
  };

  const addFriend = (f: Partner) => {
    addFriendMut.mutate({ friendId: f.id });
  };

  return (
    <div className="flex h-full flex-col pb-24 pt-2">
      <div className="flex-1">
        <Tabs
          className="tabs-nowrap tabs-center"
          items={[
            {
              key: 'animals',
              label: '小动物',
              children: <AnimalCarePanel />,
            },
            {
              key: 'friends',
              label: '好友',
              children: (
                <div className="h-[calc(100dvh-210px)] space-y-3 overflow-y-auto px-2 no-scrollbar pt-3 sm:h-[630px]">
                  {/* 好友申请提示 */}
                  {incoming.length > 0 && (
                    <motion.button
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setAddOpen(true)}
                      className="flex w-full items-center gap-2.5 rounded-2xl bg-[#fdf3e0] px-4 py-3 text-left shadow-sm"
                    >
                      <span className="text-lg">💌</span>
                      <p className="flex-1 font-round text-[12px] font-semibold text-[#a88a3b]">
                        {incoming.length} 位伙伴想加你为好友
                      </p>
                      <span className="text-[10px] font-medium text-[#a88a3b]/70">去处理 →</span>
                    </motion.button>
                  )}

                  {/* 收到的 PK 挑战 */}
                  {incomingBattle && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl bg-[#f6ece9] px-4 py-3 shadow-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-lg">⚔️</span>
                        <p className="flex-1 font-round text-[12px] font-semibold text-[#a85b3b]">
                          {incomingBattle.opponent.name} 向你发起散步 PK！
                        </p>
                      </div>
                      <p className="mt-1 text-[10px] font-medium text-[#a85b3b]/70">
                        接受后两人同时开跑，比谁拍的颜色多
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <Button
                          size="small"
                          type="primary"
                          block
                          disabled={respondMut.isPending}
                          onClick={() => respondMut.mutate({ battleId: incomingBattle.battleId, accept: true })}
                        >
                          应战 ⚔️
                        </Button>
                        <Button
                          size="small"
                          block
                          disabled={respondMut.isPending}
                          onClick={() => respondMut.mutate({ battleId: incomingBattle.battleId, accept: false })}
                        >
                          婉拒
                        </Button>
                      </div>
                    </motion.div>
                  )}

                  {/* 发出的挑战等待中 */}
                  {outgoingBattle && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center gap-2.5 rounded-2xl bg-white/60 px-4 py-3"
                    >
                      <span className="text-lg">⏳</span>
                      <p className="flex-1 font-round text-[11px] font-semibold text-[#6b6b70]">
                        等 {outgoingBattle.opponent.name} 应战中…
                      </p>
                      <button
                        onClick={() => cancelBattleMut.mutate({ battleId: outgoingBattle.battleId })}
                        className="text-[10px] font-medium text-[#9d9da2] underline underline-offset-2"
                      >
                        撤回
                      </button>
                    </motion.div>
                  )}

                  {/* 今日散步榜 */}
                  {overviewQuery.isLoading && (
                    <p className="py-10 text-center text-[12px] font-medium opacity-60">伙伴们加载中…</p>
                  )}
                  {!overviewQuery.isLoading && (
                  <>
                  {/* 领奖台：前 3 名 + 查看榜单入口 */}
                  <Card>
                    <div className="flex items-center justify-between">
                      <p className="font-round text-[13px] font-semibold">🏆 今日散步榜</p>
                      <button
                        onClick={() => setRankingOpen(true)}
                        className="flex items-center gap-0.5 font-round text-[10px] font-semibold text-[#7c81d8]"
                      >
                        <Trophy size={11} /> 查看榜单
                      </button>
                    </div>
                    {/* 全服 / 好友 榜切换 */}
                    <div className="mt-2.5 flex gap-1.5">
                      {([['global', '全服'], ['friends', '好友']] as const).map(([key, label]) => (
                        <button
                          key={key}
                          onClick={() => setRankingTab(key)}
                          className={`rounded-full px-3 py-1 text-[10px] font-semibold transition-colors ${
                            rankingTab === key
                              ? 'bg-[#3b3b3e] text-white'
                              : 'bg-white/70 text-[#3b3b3e]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {rankingTab === 'global' && globalRankingQuery.isLoading && (
                      <p className="mt-3 text-center text-[11px] font-medium opacity-60">全服榜加载中…</p>
                    )}
                    {!(rankingTab === 'global' && globalRankingQuery.isLoading) && podium.length > 0 ? (
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {podium.map((r, i) => (
                          <motion.div
                            key={r.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 + i * 0.07, duration: 0.3 }}
                            className={`flex flex-col items-center rounded-2xl py-3 ${
                              r.isMe ? 'bg-[#eef4e8] ring-1 ring-[#8ac68a]' : 'bg-white/60'
                            }`}
                          >
                            <span className="text-lg">{MEDALS[i]}</span>
                            <span className={`mt-1 rounded-full ${r.isMe ? 'ring-2 ring-[#8ac68a]' : ''}`}>
                              <Avatar name={r.name} emoji={r.avatar} size="h-10 w-10 text-base" userId={r.id} onOpenProfile={openProfile} />
                            </span>
                            <p className="mt-1.5 max-w-full truncate font-round text-[11px] font-semibold">{r.name}</p>
                            <p className="font-round text-[15px] font-bold text-[#3b3b3e]">{r.todayColors}</p>
                            <p className="text-[8px] font-medium opacity-60">今日色</p>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      !(rankingTab === 'global' && globalRankingQuery.isLoading) && (
                        <p className="mt-3 text-center text-[11px] font-medium opacity-60">还没有排名数据，去拍几张颜色吧 🐾</p>
                      )
                    )}
                  </Card>

                  {/* 搜索好友 + 添加 / 多人 PK */}
                  <div className="flex items-center gap-1.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-[#e8e2ce] bg-[#fdfbf2] px-3 py-1.5">
                      <Search size={13} className="shrink-0 text-[#9d9da2]" />
                      <input
                        value={friendQuery}
                        onChange={(e) => setFriendQuery(e.target.value)}
                        placeholder="搜索好友"
                        className="min-w-0 flex-1 bg-transparent font-round text-[12px] font-medium text-[#3b3b3e] outline-none placeholder:text-[#b4a88e]"
                      />
                      {friendQuery && (
                        <button onClick={() => setFriendQuery('')} className="shrink-0 text-[#9d9da2]">
                          <X size={12} />
                        </button>
                      )}
                    </div>
                    <Button size="small" icon={<UserPlus size={12} />} onClick={() => setAddOpen(true)}>添加</Button>
                    <Button size="small" icon={<Crown size={12} />} onClick={() => setVipOpen(true)}>PK</Button>
                  </div>

                  {/* 紧凑好友列表（memo + key 稳定，大量好友也流畅） */}
                  {filteredFriends.length > 0 ? (
                    <div className="space-y-2">
                      {filteredFriends.map((f) => (
                        <FriendRow
                          key={f.id}
                          userId={f.id}
                          name={f.name}
                          avatar={f.avatar}
                          total={f.total}
                          colorKinds={f.colorKinds}
                          todayColors={f.todayColors}
                          streak={f.streak}
                          activeBattle={!!activeBattle}
                          onPk={() => pkAction(f)}
                          onOpenProfile={openProfile}
                        />
                      ))}
                    </div>
                  ) : (
                    friends.length === 0 ? (
                      <p className="py-6 text-center text-[12px] font-medium opacity-60">
                        还没有伙伴，点上方「添加」认识几位吧 🐾
                      </p>
                    ) : (
                      <p className="py-6 text-center text-[12px] font-medium opacity-60">
                        没有叫「{friendQuery}」的好友
                      </p>
                    )
                  )}

                  {/* 可能认识的人（折叠，可在设置中关闭） */}
                  {showWalkers && candidates.length > 0 && (
                    <div className="rounded-2xl bg-white/40">
                      <button
                        onClick={() => setCandidatesOpen((v) => !v)}
                        className="flex w-full items-center justify-between px-4 py-2.5"
                      >
                        <span className="font-round text-[11px] font-semibold opacity-70">也在散步的人 · {candidates.length}</span>
                        <motion.span animate={{ rotate: candidatesOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                          <ChevronDown size={13} className="opacity-50" />
                        </motion.span>
                      </button>
                      <AnimatePresence>
                        {candidatesOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="space-y-2 px-3 pb-3">
                              {candidates.map((f) => (
                                <div key={f.id} className="flex items-center gap-2.5 rounded-xl bg-white/60 px-3 py-2">
                                  <Avatar name={f.name} emoji={f.avatar} size="h-8 w-8 text-sm" userId={f.id} onOpenProfile={openProfile} />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-round text-[11px] font-semibold">{f.name}</p>
                                    <p className="text-[9px] font-medium opacity-60">📷 {f.total} · 🔥 {f.streak}</p>
                                  </div>
                                  <Button size="small" type="primary" onClick={() => addFriend(f)}>添加</Button>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                  </>
                  )}
                </div>
              ),
            },
            {
              key: 'community',
              label: '社区',
              children: (
                <div className="h-[calc(100dvh-210px)] space-y-4 overflow-y-auto px-2 no-scrollbar pt-3 sm:h-[630px]">
                  {/* 北京行 · 常驻地域活动入口 */}
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setBeijingOpen(true)}
                    className="block w-full text-left"
                  >
                    <div
                      className="rounded-2xl px-4 py-3 shadow-book"
                      style={{ background: 'linear-gradient(135deg, #a84434, #7a3b2e)' }}
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                          <Landmark size={20} color="#f9e8d0" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-round text-[12px] font-semibold text-[#f9e8d0]">
                            北京行 · 红墙绿瓦间
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-[#e8c9a8]">
                            我把北京的颜色，装进了一本诗集里
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
                              <motion.div
                                className="h-full rounded-full bg-[#f3d9a8]"
                                animate={{ width: `${((beijingQuery.data?.doneCount ?? 0) / 4) * 100}%` }}
                              />
                            </div>
                            <span className="font-round text-[10px] font-semibold text-[#f3d9a8]">
                              {beijingQuery.data?.doneCount ?? 0}/4
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.button>

                  {/* 九宫格颜色挑战入口 */}
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setBingoOpen(true)}
                    className="block w-full text-left"
                  >
                    <Card color="app-yellow">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-[#a88a3b]">
                          <LayoutGrid size={20} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-round text-[12px] font-semibold">九宫格颜色挑战 · 限时活动</p>
                          <p className="mt-0.5 text-[10px] font-medium opacity-75">
                            填满 9 格 → 转发集赞 → 达标兑奖
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/70">
                              <motion.div
                                className="h-full rounded-full bg-[#a88a3b]"
                                animate={{ width: `${(bingoFilled / 9) * 100}%` }}
                              />
                            </div>
                            <span className="font-round text-[10px] font-semibold">
                              {bingoQuery.data?.status === 'published' ? '已发布 🎉' : `${bingoFilled}/9`}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Card>
                  </motion.button>

                  <Button type="primary" icon={<Send size={13} />} block onClick={() => setPublishOpen(true)}>
                    发布
                  </Button>

                  {feedQuery.isLoading && (
                    <p className="py-10 text-center text-[12px] font-medium opacity-60">社区加载中…</p>
                  )}
                  {!feedQuery.isLoading && posts.length === 0 && (
                    <div className="py-12 text-center">
                      <p className="text-3xl">🌱</p>
                      <p className="mt-2 text-[12px] font-semibold opacity-70">社区还很安静</p>
                      <p className="mt-1 text-[10px] font-medium opacity-50">发第一条动态，分享你今天的小颜色吧</p>
                    </div>
                  )}
                  {posts.map((p, i) => {
                    const c = getColor(p.colorId);
                    /* 彩团卡帖子：解析彩团快照 */
                    const ballCard = p.ballData
                      ? (JSON.parse(p.ballData) as { name: string; colors: BallColorWeight[]; lucky: boolean; day: string })
                      : null;
                    return (
                      <motion.article
                        key={p.id}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05, duration: 0.35 }}
                      >
                        <Card>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={p.authorName} emoji={p.authorAvatar} userId={p.userId} onOpenProfile={openProfile} />
                            <p className="flex-1 font-round text-[12px] font-semibold">{p.authorName}</p>
                            <span className="text-[10px] font-medium opacity-60">{fmtTime(new Date(p.createdAt))}</span>
                          </div>
                          {ballCard ? (
                            <div className="mt-2.5 flex flex-col items-center rounded-xl bg-gradient-to-b from-white/70 to-transparent py-5">
                              <ColorBallView colors={ballCard.colors} size={92} lucky={ballCard.lucky} />
                              <p className="mt-2.5 font-round text-[12px] font-bold text-[#3b3b3e]">「{ballCard.name}」</p>
                              <p className="mt-0.5 text-[9px] font-medium opacity-60">
                                {ballCard.day} 凝结的彩团{ballCard.lucky ? ' · ✨ 幸运彩团' : ''}
                              </p>
                            </div>
                          ) : p.image ? (
                            <img src={p.image} alt={p.text} className="mt-2.5 aspect-[4/3] w-full rounded-xl object-cover" />
                          ) : (
                            <PhotoArt colorId={p.colorId} seed={p.seed} className="mt-2.5 aspect-[4/3] w-full rounded-xl" />
                          )}
                          <div className="mt-2.5 flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full" style={{ background: c.hex }} />
                            <span className="font-round text-[11px] font-medium">{c.name}</span>
                          </div>
                          <p className="mt-1.5 text-[12px] font-medium leading-relaxed opacity-85">{p.text}</p>
                          <div className="mt-2 flex items-center gap-4">
                            <motion.button
                              whileTap={{ scale: 0.85 }}
                              onClick={() => toggleLike(p.id)}
                              className={`flex items-center gap-1 font-round text-[11px] font-medium ${p.likedByMe ? 'text-[#d65f5f]' : 'opacity-60'}`}
                            >
                              <motion.span key={String(p.likedByMe)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
                                <Heart size={14} fill={p.likedByMe ? '#d65f5f' : 'none'} strokeWidth={1.8} />
                              </motion.span>
                              {p.likeCount}
                            </motion.button>
                            <button
                              onClick={() => setCommentFor({ id: p.id, authorName: p.authorName })}
                              className="flex items-center gap-1 font-round text-[11px] font-medium opacity-60"
                            >
                              <MessageCircle size={14} strokeWidth={1.8} />
                              {p.commentCount}
                            </button>
                          </div>
                        </Card>
                      </motion.article>
                    );
                  })}
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* 添加好友 */}
      <Modal
        open={addOpen}
        title="添加好友"
        typewriter={false}
        width={310}
        onClose={() => setAddOpen(false)}
        footer={<Button block onClick={() => setAddOpen(false)}>完成</Button>}
      >
        <div className="space-y-4">
          {/* 收到的好友申请 */}
          {incoming.length > 0 && (
            <div className="space-y-2.5 rounded-2xl bg-[#fdf3e0] p-3">
              <p className="text-[10px] font-semibold text-[#a88a3b]">💌 收到的好友申请</p>
              {incoming.map((r) => (
                <div key={r.requestId} className="flex items-center gap-2.5">
                  <Avatar name={r.name} emoji={r.avatar} size="h-9 w-9 text-base" userId={r.id} onOpenProfile={openProfile} />
                  <div className="min-w-0 flex-1">
                    <p className="font-round text-[12px] font-semibold">{r.name}</p>
                    <p className="text-[9px] font-medium opacity-60">📷 {r.total} · 连续 {r.streak} 天</p>
                  </div>
                  <Button size="small" type="primary" onClick={() => acceptMut.mutate({ requestId: r.requestId })}>
                    通过
                  </Button>
                  <Button size="small" onClick={() => rejectMut.mutate({ requestId: r.requestId })}>
                    拒绝
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* 我发出的申请 */}
          {outgoing.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[10px] font-semibold opacity-50">我发出的申请</p>
              {outgoing.map((r) => (
                <div key={r.requestId} className="flex items-center gap-2.5">
                  <Avatar name={r.name} emoji={r.avatar} size="h-9 w-9 text-base" userId={r.id} onOpenProfile={openProfile} />
                  <p className="flex-1 font-round text-[12px] font-semibold">{r.name}</p>
                  <span className="rounded-full bg-white/70 px-2.5 py-1 text-[9px] font-semibold opacity-60">等待对方通过</span>
                </div>
              ))}
            </div>
          )}

          {/* 我的好友 ID */}
          <div className="rounded-2xl bg-white/70 px-4 py-3 text-center">
            <p className="text-[10px] font-medium opacity-60">我的好友 ID</p>
            <p className="mt-1 font-round text-2xl font-bold tracking-[0.3em] text-[#3b3b3e]">
              {overview?.me.friendCode ?? '······'}
            </p>
            <p className="mt-1 text-[9px] font-medium opacity-50">告诉朋友，搜这个 ID 就能找到你</p>
          </div>

          {/* 搜索 ID 添加：6 位分格输入，满 6 位自动搜索 */}
          <div>
            <p className="mb-2 text-[10px] font-semibold opacity-60">输入对方的好友 ID（6 位数字）</p>
            <OTPInput
              value={searchCode}
              onChange={setSearchCode}
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              containerClassName="w-full"
              render={({ slots }) => (
                <div className="flex w-full gap-1">
                  {slots.map((slot, idx) => (
                    <OtpSlot key={idx} char={slot.char} hasFakeCaret={slot.hasFakeCaret} />
                  ))}
                </div>
              )}
            />
          </div>

          {/* 搜索结果 */}
          {searchedCode.length > 0 && (
            <div className="rounded-2xl bg-white/50 px-3 py-2.5">
              {searchQuery.isLoading ? (
                <p className="py-1 text-center text-[11px] font-medium opacity-60">搜索中…</p>
              ) : searchQuery.data ? (
                <div className="flex items-center gap-3">
                  <Avatar name={searchQuery.data.name} emoji={searchQuery.data.avatar} size="h-10 w-10 text-lg" userId={searchQuery.data.id} onOpenProfile={openProfile} />
                  <div className="flex-1">
                    <p className="font-round text-[12px] font-semibold">{searchQuery.data.name}</p>
                    <p className="text-[10px] font-medium opacity-60">
                      ID {searchQuery.data.friendCode} · 📷 {searchQuery.data.total}
                    </p>
                  </div>
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => {
                      addFriend(searchQuery.data!);
                      setSearchCode('');
                      setSearchedCode('');
                    }}
                  >
                    添加
                  </Button>
                </div>
              ) : (
                <p className="py-1 text-center text-[11px] font-medium opacity-60">
                  没有找到 ID 为 {searchedCode} 的用户
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>


      {/* 多人 PK → 会员 */}
      <Modal
        open={vipOpen}
        title="多人 PK"
        typewriter={false}
        width={300}
        onClose={() => setVipOpen(false)}
        footer={
          <Button type="primary" block onClick={() => { setVipOpen(false); Notification.success({ message: '会员功能即将上线，敬请期待 👑', position: 'top' }); }}>
            升级会员解锁
          </Button>
        }
      >
        <p className="text-center text-[12px] font-medium leading-relaxed opacity-75">
          目前一次只能和一位伙伴 PK。
          <br />
          升级会员即可发起 3-5 人的颜色大乱斗 👑
        </p>
      </Modal>

      {/* 今日散步榜完整榜单（前 20 名） */}
      <Modal
        open={rankingOpen}
        title={`🏆 今日散步榜 · ${rankingTab === 'global' ? '全服' : '好友'} · 前 20 名`}
        typewriter={false}
        width={340}
        onClose={() => setRankingOpen(false)}
        footer={<Button block onClick={() => setRankingOpen(false)}>关闭</Button>}
      >
        {/* 榜单内 Tab 切换 */}
        <div className="mb-3 flex gap-1.5">
          {([['global', '全服'], ['friends', '好友']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRankingTab(key)}
              className={`rounded-full px-3 py-1 text-[10px] font-semibold transition-colors ${
                rankingTab === key
                  ? 'bg-[#3b3b3e] text-white'
                  : 'bg-white/70 text-[#3b3b3e]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {rankingTab === 'global' && globalRankingQuery.isLoading ? (
          <p className="py-8 text-center text-[12px] font-medium opacity-60">全服榜加载中…</p>
        ) : topRanking.length > 0 ? (
          <div className="max-h-[55vh] space-y-2 overflow-y-auto no-scrollbar">
            {topRanking.map((r, i) => (
              <div
                key={r.id}
                className={`flex items-center gap-2.5 rounded-2xl px-3 py-2 ${
                  r.isMe ? 'bg-[#eef4e8] ring-1 ring-[#8ac68a]' : 'bg-white/60'
                }`}
              >
                <span className="w-6 shrink-0 text-center text-[13px]">
                  {i < 3 ? MEDALS[i] : <span className="font-round text-[11px] font-semibold opacity-50">{i + 1}</span>}
                </span>
                <span className={`shrink-0 rounded-full ${r.isMe ? 'ring-2 ring-[#8ac68a]' : ''}`}>
                  <Avatar name={r.name} emoji={r.avatar} size="h-9 w-9 text-base" userId={r.id} onOpenProfile={(id) => { setRankingOpen(false); openProfile(id); }} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-round text-[12px] font-semibold">
                    {r.name}{r.isMe && <span className="ml-1 text-[9px] font-bold text-[#6b8a5b]">我</span>}
                  </p>
                  <p className="text-[9px] font-medium opacity-60">📷 {r.total} · 🎨 {r.colorKinds} 色</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-round text-[14px] font-bold text-[#3b3b3e]">{r.todayColors}</p>
                  <p className="flex items-center justify-end gap-0.5 text-[8px] font-medium opacity-60">
                    <Flame size={9} className="text-[#e59266]" />{r.streak}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-8 text-center text-[12px] font-medium opacity-60">还没有排名数据</p>
        )}
        {/* 全服榜底部：我的排名 */}
        {rankingTab === 'global' && globalMyRank !== null && (
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#eef4e8] px-4 py-2.5 ring-1 ring-[#8ac68a]">
            <p className="font-round text-[11px] font-semibold text-[#6b8a5b]">我的排名</p>
            <p className="font-round text-[14px] font-bold text-[#3b3b3e]">
              第 {globalMyRank} 名 <span className="text-[10px] font-medium opacity-60">/ {globalTotalUsers} 人</span>
            </p>
          </div>
        )}
      </Modal>

      {/* 发布到社区 */}
      <Modal
        open={publishOpen}
        title="分享今天的小颜色"
        typewriter={false}
        width={320}
        onClose={() => setPublishOpen(false)}
        footer={
          <Button type="primary" block onClick={publish}>发布</Button>
        }
      >
        {/* 配图：从我的照片里选 / 本地上传 */}
        <p className="text-[11px] font-semibold opacity-70">配图（可选）</p>
        {publishImage ? (
          <div className="relative mt-2">
            <img src={publishImage} alt="配图" className="aspect-[4/3] w-full rounded-xl object-cover" />
            <button
              onClick={() => setPublishImage(null)}
              className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white"
            >
              <X size={12} />
            </button>
          </div>
        ) : (
          <>
            <div className="mt-2 grid max-h-36 grid-cols-4 gap-1.5 overflow-y-auto no-scrollbar">
              {photoChoices.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setPublishImage(p.image!);
                    setPublishColor(p.colorId);
                  }}
                  className="overflow-hidden rounded-lg transition-transform active:scale-95"
                >
                  <img src={p.image!} alt={p.title} className="aspect-square w-full object-cover" />
                </button>
              ))}
              {photoChoices.length === 0 && (
                <p className="col-span-4 py-3 text-center text-[10px] font-medium opacity-50">
                  还没有实拍照片，先去拍一张，或直接上传 ↓
                </p>
              )}
            </div>
            <button
              onClick={() => fileRef.current?.click()}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/70 py-2.5 text-[11px] font-semibold text-[#3b3b3e]"
            >
              <ImagePlus size={13} />
              从手机上传照片
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                pickUpload(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
          </>
        )}

        <p className="mt-3 text-[11px] font-semibold opacity-70">这条动态的颜色</p>
        <div className="mt-2 grid grid-cols-6 gap-1.5">
          {COLORS.map((c) => (
            <button
              key={c.id}
              onClick={() => setPublishColor(c.id)}
              className={`aspect-square rounded-lg transition-transform ${publishColor === c.id ? 'scale-110 ring-2 ring-[#7c81d8] ring-offset-2' : ''}`}
              style={{ background: `linear-gradient(160deg, ${c.hex}, ${c.soft})` }}
            />
          ))}
        </div>
        <div className="mt-3">
          <Input
            placeholder="写点什么…"
            value={publishText}
            onChange={(e) => setPublishText(e.target.value)}
          />
        </div>
      </Modal>

      {/* 评论 */}
      <Drawer
        open={commentFor !== null}
        placement="bottom"
        height="65%"
        className="phone-drawer"
        title={commentFor ? `${commentFor.authorName} 的评论区` : undefined}
        onClose={() => setCommentFor(null)}
      >
        {commentFor && (
          <div className="flex h-full flex-col pb-4">
            <div className="flex-1 space-y-3 overflow-y-auto no-scrollbar">
              {commentsQuery.isLoading && (
                <p className="py-6 text-center text-[12px] font-medium opacity-60">评论加载中…</p>
              )}
              {!commentsQuery.isLoading && (commentsQuery.data ?? []).length === 0 && (
                <p className="py-6 text-center text-[12px] font-medium opacity-60">还没有评论，抢个沙发～</p>
              )}
              {(commentsQuery.data ?? []).map((cm) => (
                <motion.div key={cm.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2.5">
                  <Avatar name={cm.authorName} emoji={cm.authorAvatar} userId={cm.userId} onOpenProfile={openProfile} />
                  <div className="rounded-2xl rounded-tl-sm bg-white/70 px-3 py-2">
                    <p className="font-round text-[11px] font-semibold">{cm.authorName}</p>
                    <p className="text-[12px] font-medium opacity-85">{cm.text}</p>
                  </div>
                </motion.div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <div className="flex-1">
                <Input placeholder="说点好听的…" value={commentText} onChange={(e) => setCommentText(e.target.value)} />
              </div>
              <Button type="primary" icon={<Send size={13} />} onClick={sendComment} />
            </div>
          </div>
        )}
      </Drawer>

      {/* 九宫格颜色挑战 */}
      <AnimatePresence>
        {bingoOpen && <BingoActivity onClose={() => setBingoOpen(false)} />}
        {beijingOpen && <BeijingActivity onClose={() => setBeijingOpen(false)} />}
      </AnimatePresence>

      {/* PK 双人战场 */}
      <AnimatePresence>
        {arenaId !== null && (
          <BattleArena
            battleId={arenaId}
            myId={overview?.me.id ?? 0}
            onClose={() => {
              setArenaDismissed(arenaId);
              setArenaId(null);
              utils.battle.current.invalidate();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
