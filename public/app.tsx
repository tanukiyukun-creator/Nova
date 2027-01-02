import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import {
  initializeFirestore,
  doc,
  setDoc,
  onSnapshot,
  increment,
  setLogLevel,
} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js';
import {
  Home,
  MessageSquare,
  BookOpen,
  Calendar,
  ClipboardList,
  Settings,
  Gamepad2,
  Phone,
  Video,
  PhoneOff,
  ShieldCheck,
  Crown,
  Check,
  X,
  Plus,
  Trash2,
  Search,
  ChevronRight,
  ChevronLeft,
  Clock,
  Send,
  Award,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  Circle,
  RefreshCw,
  LogOut,
  LayoutGrid,
  List,
  Edit3,
  Eraser,
} from 'lucide-react';

// ==========================================
// クラウド共有データベース初期化（全員でデータ共有・同期）
// ==========================================
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : null;
const firebaseApp = firebaseConfig ? initializeApp(firebaseConfig) : null;
const auth = firebaseApp ? getAuth(firebaseApp) : null;
if (firebaseApp) {
  setLogLevel('silent');
}
const db = firebaseApp
  ? initializeFirestore(firebaseApp, {
      experimentalAutoDetectLongPolling: true,
    })
  : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'nova-school-platform';

const API_TOKEN_KEY = 'nova_api_token';
const formatBytesForDisplay = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  if (n < 1024 ** 4) return `${(n / 1024 ** 3).toFixed(2)} GB`;
  return `${(n / 1024 ** 4).toFixed(2)} TB`;
};
const getApiToken = () => {
  try { return localStorage.getItem(API_TOKEN_KEY) || ''; } catch { return ''; }
};
window.addEventListener('message', async (event) => {
  if (event.origin !== window.location.origin) return;
  if (event.data?.type === 'nova-request-api-token') {
    const token = getApiToken();
    try {
      event.source?.postMessage({ type: 'nova-api-token', token }, event.origin);
    } catch {}
    return;
  }
  if (event.data?.type === 'nova-request-game-ticket' && event.data?.gameId === 'neon-snake-battle') {
    try {
      const session = await apiRequest('/api/games/session', {
        method: 'POST',
        body: JSON.stringify({ gameId: 'neon-snake-battle' }),
      });
      event.source?.postMessage({ type: 'nova-game-ticket', ticket: session?.ticket || '' }, event.origin);
    } catch {
      try { event.source?.postMessage({ type: 'nova-game-ticket', ticket: '' }, event.origin); } catch {}
    }
  }
});

const setApiToken = (token) => {
  try {
    if (token) localStorage.setItem(API_TOKEN_KEY, token);
    else localStorage.removeItem(API_TOKEN_KEY);
  } catch {}
};
const apiRequest = async (path, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = getApiToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response = await fetch(path, { ...options, credentials: 'include', headers });
  let body = null;
  try { body = await response.json(); } catch {}

  // ローカルに古いAPIトークンが残っていても、現在のログインCookieを優先して復旧する。
  if (response.status === 401 && token) {
    try {
      const cookieHeaders = { 'Content-Type': 'application/json', ...(options.headers || {}) };
      response = await fetch(path, { ...options, credentials: 'include', headers: cookieHeaders });
      body = null;
      try { body = await response.json(); } catch {}
      if (response.ok) {
        try { localStorage.removeItem(API_TOKEN_KEY); } catch {}
        return body;
      }
    } catch {}
  }

  if (!response.ok) throw new Error(body?.error || `API request failed: ${response.status}`);
  return body;
};
const apiUserToLocal = (u) => ({
  id: u.id,
  school: u.schoolName || u.school || '',
  grade: u.grade ? `${u.grade}年`.replace('1年年','1年').replace('2年年','2年').replace('3年年','3年') : '',
  className: u.className || '',
  attendanceNumber: Number(u.attendanceNo || u.attendanceNumber || 0),
  lastName: u.lastName || '',
  firstName: u.firstName || '',
  roles: Array.from(new Set([u.role, ...(u.adminRoles || [])].filter(Boolean))),
  avatarText: (u.lastName || u.displayName || 'N').slice(0, 1),
  icon: u.icon || '',
});

// ==========================================
// 初期データ・定数定義
// ==========================================

const SUPER_ADMIN_CREDENTIALS = {
  grade: '1年',
  className: '5組',
  attendanceNumber: 25,
  lastName: '谷利',
  firstName: '優樹',
  passwords: ['Live0731_', 'Live0731_ha'],
};

const INITIAL_USER = {
  id: 'u-1',
  school: '山村学園高校',
  grade: '1年',
  className: '5組',
  attendanceNumber: 25,
  lastName: '谷利',
  firstName: '優樹',
  password: 'Live0731_',
  roles: ['SUPER_ADMIN', 'CLASS_ADMIN'],
  avatarText: '谷',
};

const EMPTY_TIMETABLE = {
  月: [],
  火: [],
  水: [],
  木: [],
  金: [],
  土: [],
  日: [],
};

const STORAGE_VERSION = 'nova_school_platform_state_v3_real';
const LEGACY_STORAGE_KEYS = ['nova_school_platform_state_v2'];

const normalizeClassName = (value = '') => {
  let text = String(value ?? '').normalize('NFKC').replace(/\s+/g, '').trim();
  if (!text) return '';
  const numeric = text.replace(/組$/, '');
  return /^\d+$/.test(numeric) ? numeric + '組' : text;
};

const getClassTimetableKey = (userLike) => {
  const school = getSchoolKey(userLike?.school);
  const grade = String(userLike?.grade || '').trim();
  const className = normalizeClassName(userLike?.className);
  return `${school}__${grade}__${className}`;
};

const getSchoolKey = (schoolName) => String(schoolName || '').trim();

const normalizeName = (val = '') => val.replace(/\s+/g, '').trim();

const isSuperAdminAccount = (userLike) => {
  if (!userLike) return false;
  const fullName = normalizeName(`${userLike.lastName || ''}${userLike.firstName || ''}`);
  return (
    Number(userLike.attendanceNumber) === SUPER_ADMIN_CREDENTIALS.attendanceNumber &&
    (userLike.grade || '1年') === SUPER_ADMIN_CREDENTIALS.grade &&
    (userLike.className || '5組') === SUPER_ADMIN_CREDENTIALS.className &&
    fullName === `${SUPER_ADMIN_CREDENTIALS.lastName}${SUPER_ADMIN_CREDENTIALS.firstName}`
  );
};

// プレートのカラーアクセント定義
const PLATE_COLORS = {
  gold: {
    id: 'gold',
    label: 'ゴールド',
    bg: 'bg-[#1D1B14]/90',
    border: 'border-[#D4AF37]/45',
    accent: 'bg-[#D4AF37]',
    text: 'text-[#F5E6B8]',
    dot: 'bg-[#D4AF37]',
  },
  blue: {
    id: 'blue',
    label: 'サファイア',
    bg: 'bg-[#111C2E]/90',
    border: 'border-sky-400/40',
    accent: 'bg-sky-400',
    text: 'text-sky-200',
    dot: 'bg-sky-400',
  },
  emerald: {
    id: 'emerald',
    label: 'エメラルド',
    bg: 'bg-[#10221E]/90',
    border: 'border-emerald-400/40',
    accent: 'bg-emerald-400',
    text: 'text-emerald-200',
    dot: 'bg-emerald-400',
  },
  rose: {
    id: 'rose',
    label: 'クリムゾン',
    bg: 'bg-[#24131A]/90',
    border: 'border-rose-400/40',
    accent: 'bg-rose-400',
    text: 'text-rose-200',
    dot: 'bg-rose-400',
  },
  purple: {
    id: 'purple',
    label: 'アメジスト',
    bg: 'bg-[#1C1429]/90',
    border: 'border-purple-400/40',
    accent: 'bg-purple-400',
    text: 'text-purple-200',
    dot: 'bg-purple-400',
  },
  slate: {
    id: 'slate',
    label: 'アイボリー',
    bg: 'bg-[#161B26]/90',
    border: 'border-slate-400/35',
    accent: 'bg-slate-300',
    text: 'text-[#F5F5F0]',
    dot: 'bg-slate-300',
  },
};

// 山村学園高校 1年5組 標準時間割プレートデータ
const INITIAL_TIMETABLE = {
  月: [
    { period: 1, subject: '現代の国語', teacher: '佐藤 健一', room: '1-5教室', color: 'rose', change: null },
    { period: 2, subject: '数学I', teacher: '高橋 誠', room: '1-5教室', color: 'blue', change: null },
    { period: 3, subject: '英語コミュニケーションI', teacher: 'Smith / 鈴木', room: 'LL教室', color: 'gold', change: { type: '教室変更', note: '1-5教室 → LL教室' } },
    { period: 4, subject: '生物基礎', teacher: '田中 美咲', room: '生物実験室', color: 'emerald', change: null },
    { period: 5, subject: '歴史総合', teacher: '伊藤 博文', room: '1-5教室', color: 'purple', change: null },
    { period: 6, subject: '体育', teacher: '山本 剛', room: '第1体育館', color: 'slate', change: null },
  ],
  火: [
    { period: 1, subject: '数学A', teacher: '高橋 誠', room: '1-5教室', color: 'blue', change: null },
    { period: 2, subject: '言語文化', teacher: '小林 雅子', room: '1-5教室', color: 'rose', change: null },
    { period: 3, subject: '論理・表現I', teacher: '鈴木 陽子', room: '1-5教室', color: 'gold', change: null },
    { period: 4, subject: '化学基礎', teacher: '渡辺 徹', room: '化学実験室', color: 'emerald', change: null },
    { period: 5, subject: '地理総合', teacher: '中村 俊輔', room: '1-5教室', color: 'purple', change: null },
    { period: 6, subject: '情報I', teacher: '加藤 亮', room: 'PC室2', color: 'slate', change: null },
  ],
  水: [
    { period: 1, subject: '英語コミュニケーションI', teacher: '鈴木 陽子', room: '1-5教室', color: 'gold', change: null },
    { period: 2, subject: '現代の国語', teacher: '佐藤 健一', room: '1-5教室', color: 'rose', change: null },
    { period: 3, subject: '数学I', teacher: '高橋 誠', room: '1-5教室', color: 'blue', change: { type: '教科変更', note: '数学I → 数学A（演習）' } },
    { period: 4, subject: '保健', teacher: '山本 剛', room: '1-5教室', color: 'slate', change: null },
    { period: 5, subject: '美術I', teacher: '斉藤 絵里', room: '美術室', color: 'purple', change: null },
    { period: 6, subject: 'LHR', teacher: '高橋 誠', room: '1-5教室', color: 'emerald', change: null },
  ],
  木: [
    { period: 1, subject: '生物基礎', teacher: '田中 美咲', room: '1-5教室', color: 'emerald', change: null },
    { period: 2, subject: '歴史総合', teacher: '伊藤 博文', room: '1-5教室', color: 'purple', change: null },
    { period: 3, subject: '数学A', teacher: '高橋 誠', room: '1-5教室', color: 'blue', change: null },
    { period: 4, subject: '言語文化', teacher: '小林 雅子', room: '1-5教室', color: 'rose', change: null },
    { period: 5, subject: '体育', teacher: '山本 剛', room: 'グラウンド', color: 'slate', change: null },
    { period: 6, subject: '英語コミュニケーションI', teacher: '鈴木 陽子', room: '1-5教室', color: 'gold', change: null },
  ],
  金: [
    { period: 1, subject: '化学基礎', teacher: '渡辺 徹', room: '1-5教室', color: 'emerald', change: null },
    { period: 2, subject: '論理・表現I', teacher: 'Smith / 鈴木', room: '1-5教室', color: 'gold', change: null },
    { period: 3, subject: '地理総合', teacher: '中村 俊輔', room: '1-5教室', color: 'purple', change: null },
    { period: 4, subject: '数学I', teacher: '高橋 誠', room: '1-5教室', color: 'blue', change: null },
    { period: 5, subject: '情報I', teacher: '加藤 亮', room: 'PC室2', color: 'slate', change: null },
    { period: 6, subject: '総合的な探究の時間', teacher: '学年団', room: '1-5教室', color: 'rose', change: null },
  ],
  土: [
    { period: 1, subject: '数学I・A演習', teacher: '高橋 誠', room: '1-5教室', color: 'blue', change: null },
    { period: 2, subject: '英語演習', teacher: '鈴木 陽子', room: '1-5教室', color: 'gold', change: null },
    { period: 3, subject: '国語演習', teacher: '佐藤 健一', room: '1-5教室', color: 'rose', change: { type: '休講', note: '教員出張のため自習' } },
    { period: 4, subject: '週末課題確認', teacher: '高橋 誠', room: '1-5教室', color: 'emerald', change: null },
  ],
  日: [],
};

// 学習教材データ
const STUDY_BOOKS = {
  target1200: {
    id: 'target1200',
    title: 'ターゲット1200',
    category: '英単語（基礎〜共通テスト）',
    totalWords: 1200,
    words: [
      { id: 1, word: 'change', meaning: '変える', example: 'It is hard to change his mind.', choices: ['変える', '守る', '壊す', '隠す'] },
      { id: 2, word: 'learn', meaning: '学ぶ', example: 'We learn English at school.', choices: ['教える', '学ぶ', '忘れる', '探す'] },
      { id: 3, word: 'help', meaning: '手伝う，助ける', example: 'Can you help me with my homework?', choices: ['手伝う，助ける', '邪魔する', '放置する', '眺める'] },
      { id: 4, word: 'need', meaning: '必要とする', example: 'I need your help.', choices: ['拒絶する', '必要とする', '避ける', '望む'] },
      { id: 5, word: 'live', meaning: '住んでいる', example: 'I live in Saitama.', choices: ['住んでいる', '歩く', '飛ぶ', '眠る'] },
      { id: 6, word: 'run', meaning: '走る', example: 'He runs fast in the park.', choices: ['走る', '止まる', '座る', '歌う'] },
      { id: 7, word: 'start', meaning: '始める', example: 'Let us start the lesson.', choices: ['始める', '終わらせる', '隠す', '忘れる'] },
      { id: 8, word: 'stop', meaning: '止まる、やめる', example: 'Please stop talking.', choices: ['止まる、やめる', '動かす', '続ける', '始める'] },
      { id: 9, word: 'move', meaning: '動く、引っ越す', example: 'We will move to Tokyo next month.', choices: ['動く、引っ越す', '留まる', '眠る', '隠す'] },
      { id: 10, word: 'play', meaning: '遊ぶ、(楽器を)演奏する', example: 'Children play soccer after school.', choices: ['遊ぶ、(楽器を)演奏する', '働く', '泣く', '走る'] },
    ],
  },
  target1900: {
    id: 'target1900',
    title: 'ターゲット1900',
    category: '英単語（難関大入試）',
    totalWords: 1900,
    words: [
      { id: 101, word: 'inevitable', meaning: '避けられない、必然的な', example: 'Change is an inevitable part of life.', choices: ['避けられない、必然的な', '一時的な', '曖昧な', '自発的な'] },
      { id: 102, word: 'compensate', meaning: '埋め合わせをする、補償する', example: 'Nothing can compensate for the loss of time.', choices: ['〜を悪化させる', '埋め合わせをする、補償する', '〜を省略する', '〜を模倣する'] },
      { id: 103, word: 'diminish', meaning: '減少する、衰える', example: 'The pain will gradually diminish.', choices: ['急増する', '繁栄する', '減少する、衰える', '維持する'] },
      { id: 104, word: 'reluctant', meaning: '気が進まない、しぶしぶの', example: 'He was reluctant to admit his mistake.', choices: ['熱心な', '気が進まない、しぶしぶの', '無謀な', '寛大な'] },
      { id: 105, word: 'substantial', meaning: 'かなりの、実質的な', example: 'They made substantial progress in the research.', choices: ['些細な', '架空の', 'かなりの、実質的な', '不安定な'] },
      { id: 106, word: 'allocate', meaning: '割り当てる、配分する', example: 'The government allocated funds for education.', choices: ['割り当てる、配分する', '回収する', '拒絶する', '遅らせる'] },
      { id: 107, word: 'comprehensive', meaning: '包括的な、総合的な', example: 'We need a comprehensive plan.', choices: ['包括的な、総合的な', '限定的な', '表面的な', '個人的な'] },
      { id: 108, word: 'subsequent', meaning: 'その後の、続いて起こる', example: 'Subsequent events proved him right.', choices: ['その後の、続いて起こる', '過去の', '突然の', '無関係な'] },
      { id: 109, word: 'facilitate', meaning: '促進する、容易にする', example: 'Technology helps facilitate communication.', choices: ['促進する、容易にする', '妨げる', '複雑にする', '遅延させる'] },
      { id: 110, word: 'hypothesis', meaning: '仮説', example: 'Scientists tested the hypothesis.', choices: ['仮説', '証明された事実', '統計データ', '観察記録'] },
    ],
  },
  teppeki: {
    id: 'teppeki',
    title: '鉄壁',
    category: '東大・難関大英単語熟語',
    totalWords: 2140,
    words: [
      { id: 201, word: 'ubiquitous', meaning: '至る所に存在する、遍在する', example: 'Smartphones have become ubiquitous in modern society.', choices: ['至る所に存在する、遍在する', '極めて稀な', '有害無益な', '時代遅れの'] },
      { id: 202, word: 'scrutinize', meaning: '〜をじろじろ見る、綿密に調べる', example: 'The committee scrutinized the financial report.', choices: ['〜を一瞥する', '〜をじろじろ見る、綿密に調べる', '〜を捏造する', '〜を黙認する'] },
      { id: 203, word: 'ambiguous', meaning: '曖昧な、多義的な', example: 'His reply to the question was somewhat ambiguous.', choices: ['明快な', '断固とした', '曖昧な、多義的な', '独創的な'] },
      { id: 204, word: 'deteriorate', meaning: '悪化する、低下する', example: 'Weather conditions began to deteriorate rapidly.', choices: ['改善する', '悪化する、低下する', '安定する', '加速する'] },
      { id: 205, word: 'coherent', meaning: '首尾一貫した、筋の通った', example: 'She presented a clear and coherent argument.', choices: ['矛盾した', '首尾一貫した、筋の通った', '断片的な', '感情的な'] },
      { id: 206, word: 'meticulous', meaning: '細心の注意を払う、きめ細かな', example: 'He is meticulous about his research data.', choices: ['細心の注意を払う、きめ細かな', 'ずさんな', 'おおような', '衝動的な'] },
      { id: 207, word: 'nostalgia', meaning: '郷愁、ノスタルジー', example: 'Old photos filled her with nostalgia.', choices: ['郷愁、ノスタルジー', '恐怖心', '敵意', '嫉妬'] },
      { id: 208, word: 'pragmatic', meaning: '実用的な、現実的な', example: 'We need a pragmatic approach to solve the crisis.', choices: ['実用的な、現実的な', '理想主義的な', '抽象的な', '非現実的な'] },
      { id: 209, word: 'skeptical', meaning: '懐疑的な、疑ってかかる', example: 'Many experts remain skeptical about the new drug.', choices: ['懐疑的な、疑ってかかる', '楽観的な', '盲信的な', '肯定的な'] },
      { id: 210, word: 'vulnerable', meaning: '傷つきやすい、脆弱な', example: 'Children are especially vulnerable to infections.', choices: ['傷つきやすい、脆弱な', '頑丈な', '免疫のある', '勇敢な'] },
    ],
  },
  iroha: {
    id: 'iroha',
    title: 'いろはにほへと古文単語',
    category: '古文単語・古典常識',
    totalWords: 330,
    words: [
      { id: 301, word: 'おどろく', meaning: '(はっと)気づく、(ふと)目を覚ます', example: '風の音にぞおどろかれぬる。', choices: ['(はっと)気づく、(ふと)目を覚ます', '大騒ぎする', '心の中で祈る', '物思いに沈む'] },
      { id: 302, word: 'ののしる', meaning: '大騒ぎする、評判になる', example: '門口に人おほくののしる。', choices: ['大騒ぎする、評判になる', 'がまんする', 'ぼんやり見る', '結婚する'] },
      { id: 303, word: 'ねんず', meaning: '(心の中で)祈る、がまんする', example: '心のうちにねんず。', choices: ['(心の中で)祈る、がまんする', '思われる', '耐え忍ぶ', '歩き回る'] },
      { id: 304, word: 'おぼゆ', meaning: '(自然に)思われる、似る', example: '古のこともぞおぼゆる。', choices: ['(自然に)思われる、似る', '満足する', 'かわいい', '素晴らしい'] },
      { id: 305, word: 'あはれなり', meaning: '心底しみじみと感じられる', example: 'いとあはれなる秋の夕暮れなり。', choices: ['心底しみじみと感じられる', '退屈だ', 'むだだ', '立派だ'] },
      { id: 306, word: 'めづらし', meaning: '心惹かれる、素晴らしい、めったにない', example: 'いとめに珍しき日の光なり。', choices: ['心惹かれる、素晴らしい、めったにない', '古臭い', '見苦しい', '悲しい'] },
      { id: 307, word: 'おとなし', meaning: '大人らしい、思慮分別がある、主立っている', example: 'おとなしき人を選びて遣はす。', choices: ['大人らしい、思慮分別がある', '子供っぽい', '愚かだ', '気が短い'] },
      { id: 308, word: 'まめまめし', meaning: '誠実だ、実用的だ、まじめだ', example: 'まめまめしき有様にて暮らす。', choices: ['誠実だ、実用的だ、まじめだ', '不真面目だ', '華やかだ', '怠惰だ'] },
      { id: 309, word: 'あさまし', meaning: '驚きあきれるほどだ、思いがけない', example: 'あさましきまで物も言はず。', choices: ['驚きあきれるほどだ', '喜ばしい', '気味が悪い', '誇らしい'] },
      { id: 310, word: 'つれなし', meaning: '平然としている、冷淡だ、何ともない', example: 'つれなく見なして過ぐす。', choices: ['平然としている、冷淡だ', '親切だ', '熱心だ', '情緒豊かだ'] },
    ],
  },
};

const INITIAL_CLASSMATES = [
  {
    id: 'u-1',
    school: '山村学園高校',
    grade: '1年',
    className: '5組',
    number: 25,
    name: '谷利 優樹',
    password: 'Live0731_',
    roles: ['SUPER_ADMIN', 'CLASS_ADMIN'],
    status: 'active',
  },
];

const INITIAL_EVENTS = [];

const buildDefaultRoomsForUser = (userLike) => {
  const school = getSchoolKey(userLike?.school);
  const grade = userLike?.grade || '1年';
  const className = userLike?.className || '5組';
  return [
    {
      id: `room-class-${school}-${grade}-${className}`,
      category: 'school',
      school,
      grade,
      className,
      name: `${grade}${className} クラストーク`,
      subtitle: `${school} • ${grade}${className}専用ルーム`,
      unread: 0,
      hasElection: true,
      note: '※CLASS_ADMINまたは担任教員からの重要な連絡が配信されます',
      messages: [],
    },
  ];
};

const INITIAL_TASKS = [];

// ゲームカタログ
// 新しいゲームはここに1件追加するだけで「ゲーム」画面へ小出しで追加できます。
// ゲーム本体は独立したURL/プロジェクトでも動かせる設計です。
const GAME_CATALOG = [
  {
    id: 'glitch-human-disorder',
    title: 'GLITCH',
    subtitle: 'HUMAN DISORDER',
    genre: '心理ホラー',
    description: '日常の中に混ざる違和感を追い、少しずつ世界の正体に近づいていく。',
    status: 'available',
    path: '/games/glitch-human-disorder.html',
    preview: '/games/glitch-human-disorder.html',
  },
  {
    id: 'windows-11-horror',
    title: 'Windows 11',
    subtitle: 'FAKE OS HORROR',
    genre: 'OSホラー',
    description: 'Windows 11を思わせるデスクトップの中で、少しずつ異常が侵食していくFakeOSホラー。',
    status: 'available',
    path: '/games/windows_11_os.html',
    preview: '/games/windows_11_os.html',
  },
  {
    id: 'broken-throat-action',
    title: '割れた喉ちんこのアクション',
    subtitle: 'ACTION',
    genre: 'アクション',
    description: '複数の難易度とステージを攻略する2Dアクションゲーム。',
    status: 'available',
    path: '/games/broken-throat-action.html',
    preview: '/games/broken-throat-action.html',
  },

  {
    id: 'underfail-3-boss-battle',
    title: 'UNDERFAIL',
    subtitle: '3 BOSS BATTLE',
    genre: '2Dバトル',
    description: 'サンズ・パピルス・フラウィから相手を選び、3体それぞれ異なる攻撃パターンを攻略するUNDERFAILバトルゲーム。',
    status: 'available',
    path: '/games/underfail.html?v=20261221-5',
    preview: '/games/underfail.html?v=20261221-5',
  },
  {
    id: 'dasasa-survivor',
    title: 'ダササバイバー',
    subtitle: 'SURVIVAL ACTION',
    genre: 'サバイバルアクション',
    description: '四方八方から押し寄せるモンスターを倒し、EXPを集めてレベルアップしながら生き残るサバイバルアクションゲーム。',
    status: 'available',
    path: '/games/dasasa-survivor.html?v=20261221-5',
    preview: '/games/dasasa-survivor.html?v=20261221-5',
  },
  {
    id: 'neon-danmaku-counter',
    title: 'ネオン弾幕カウンター',
    subtitle: 'DANMAKU COUNTER',
    genre: '弾幕アクション',
    description: '迫るネオン弾幕をかわし、PARRYで敵弾を弾き返してカウンターゲージを溜め、超レーザーバーストで敵群を一掃する弾幕アクションゲーム。',
    status: 'available',
    path: '/games/neon-danmaku-counter.html?v=20261221-5',
    preview: '/games/neon-danmaku-counter.html?v=20261221-5',
  },
  {
    id: 'neon-snake-battle',
    title: 'ネオンスネーク・バトル',
    subtitle: 'NEON SNAKE BATTLE',
    genre: '対戦アクション',
    description: '光るオーブを集めて成長し、Nova利用者同士で1対1オンライン対戦をするネオンスネークゲーム。',
    status: 'available',
    path: '/games/neon-snake-battle.html?v=20261221-7',
    preview: '/games/neon-snake-battle.html?v=20261221-7',
  },
  {
    id: 'star-imposter',
    title: '宇宙人狼 DX：スター・インポスター',
    subtitle: 'STAR IMPOSTER DX',
    genre: 'オンライン人狼',
    description: 'Nova利用者と最大7人で遊べる宇宙船人狼。部屋コードで集合し、クルーとインポスターに分かれて推理するオンライン対戦。',
    status: 'available',
    path: '/games/star-imposter.html?v=20261224-1',
    preview: '/games/star-imposter.html?v=20261224-1',
  },
  {
    id: 'rhythm-game',
    title: '音ゲー',
    subtitle: 'RHYTHM GAME',
    genre: '音楽ゲーム',
    description: '4レーンのノーツをタイミングよく叩いてスコアを競う音楽ゲーム。',
    status: 'available',
    path: '/games/rhythm-game.html?v=20261221-3',
    preview: '/games/rhythm-game.html?v=20261221-3',
  },
  {
    id: 'sniper-target',
    title: 'スナイパー・ターゲットゲーム',
    subtitle: 'SNIPER TARGET',
    genre: 'シューティング',
    description: 'ターゲットを狙って撃つスナイパーゲーム。PC・スマホ・iPadに対応。',
    status: 'available',
    path: '/games/sniper-target.html?v=20261231-2',
    preview: '/games/sniper-target.html?v=20261231-2',
  },
  {
    id: 'punipuni-snowball',
    title: 'ぷにぷにスクイーズ＆雪玉',
    subtitle: 'PUNIPUNI SQUEEZE & SNOWBALL',
    genre: 'カジュアル',
    description: '背景を引っ張って雪玉を投げたり、スライムを押したり投げたりして遊ぶカジュアルゲーム。',
    status: 'available',
    path: '/games/punipuni-snowball.html?v=20261231-1',
    preview: '/games/punipuni-snowball.html?v=20261231-1',
  },
];

const INITIAL_FRIEND_REQUESTS = [];

const INITIAL_POSTS = [];

const RoleBadge = ({ role }) => {
  const styles = {
    SUPER_ADMIN: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    SCHOOL_ADMIN: 'bg-yellow-500/15 text-yellow-200 border-yellow-400/30',
    GRADE_ADMIN: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
    CLASS_ADMIN: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
    STUDENT: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  };
  const labels = {
    SUPER_ADMIN: 'SUPER_ADMIN',
    SCHOOL_ADMIN: 'SCHOOL_ADMIN',
    GRADE_ADMIN: 'GRADE_ADMIN',
    CLASS_ADMIN: 'CLASS_ADMIN',
    STUDENT: '一般生徒',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium tracking-wider rounded-full border ${
        styles[role] || styles.STUDENT
      }`}
    >
      {role === 'SUPER_ADMIN' && <Crown className="w-2.5 h-2.5 text-amber-300" />}
      {role !== 'STUDENT' && role !== 'SUPER_ADMIN' && <ShieldCheck className="w-2.5 h-2.5" />}
      {labels[role] || role}
    </span>
  );
};

function App() {
  const savedState = useMemo(() => {
    try {
      LEGACY_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
      const raw = localStorage.getItem(STORAGE_VERSION);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  // 認証状態（ログイン・新規登録）
  const [isAuthenticated, setIsAuthenticated] = useState(
    savedState?.isAuthenticated !== undefined ? Boolean(savedState.isAuthenticated) : false
  );
  const [authScreenMode, setAuthScreenMode] = useState('login');
  const [loginSchool, setLoginSchool] = useState('');
  const [loginSchoolId, setLoginSchoolId] = useState('');
  const [loginSchoolSuggestions, setLoginSchoolSuggestions] = useState([]);
  const [loginSchoolSearching, setLoginSchoolSearching] = useState(false);
  const [loginGrade, setLoginGrade] = useState('');
  const [loginClassName, setLoginClassName] = useState('');
  const [loginAttendanceNumber, setLoginAttendanceNumber] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regSchool, setRegSchool] = useState('');
  const [regSchoolId, setRegSchoolId] = useState('');
  const [regSchoolSuggestions, setRegSchoolSuggestions] = useState([]);
  const [regSchoolSearching, setRegSchoolSearching] = useState(false);
  const [regGrade, setRegGrade] = useState('');
  const [regClassName, setRegClassName] = useState('');
  const [regAttendanceNumber, setRegAttendanceNumber] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regFirstName, setRegFirstName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [regAgreedTerms, setRegAgreedTerms] = useState(true);

  useEffect(() => {
    const query = (authScreenMode === 'login' ? loginSchool : regSchool).trim();
    const setSuggestions = authScreenMode === 'login' ? setLoginSchoolSuggestions : setRegSchoolSuggestions;
    const setSearching = authScreenMode === 'login' ? setLoginSchoolSearching : setRegSchoolSearching;
    if (query.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await apiRequest('/api/schools?q=' + encodeURIComponent(query));
        if (!cancelled) setSuggestions(Array.isArray(data) ? data.slice(0, 8) : []);
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [authScreenMode, loginSchool, regSchool]);

  // ナビゲーション状態
  const [activeTab, setActiveTab] = useState(savedState?.activeTab || 'home');

  // ユーザー・権限状態
  const [currentUser, setCurrentUser] = useState(() => {
    const baseUser = savedState?.currentUser || INITIAL_USER;
    if (isSuperAdminAccount(baseUser)) {
      return {
        ...baseUser,
        attendanceNumber: 25,
        lastName: '谷利',
        firstName: '優樹',
        roles: Array.from(new Set(['SUPER_ADMIN', 'CLASS_ADMIN', ...(baseUser.roles || [])])),
      };
    }
    return baseUser;
  });

  const effectiveRoles = useMemo(() => {
    return currentUser.roles || [];
  }, [currentUser.roles]);

  // STUDENT は通常アカウントの標準ロールであり、管理者権限として扱わない。
  // 管理者コントロールパネルや管理者向け操作は、実際の管理者ロールだけで判定する。
  const ADMIN_ROLES = ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'GRADE_ADMIN', 'CLASS_ADMIN'];
  const adminRolesOnly = useMemo(
    () => effectiveRoles.filter((role) => ADMIN_ROLES.includes(role)),
    [effectiveRoles]
  );
  const isAnyAdmin = adminRolesOnly.length > 0;
  const isSuperAdmin = adminRolesOnly.includes('SUPER_ADMIN');
  const isClassAdmin = adminRolesOnly.includes('CLASS_ADMIN') || isSuperAdmin;

  // ページを再読み込みしてローカルの認証状態が消えていても、
  // HttpOnlyセッションCookieが有効ならサーバーから現在のアカウントを復旧する。
  // これにより「アカウントが消えたように見える」状態を防ぐ。
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiRequest('/api/me');
        if (cancelled || !data?.id) return;
        const apiUser = apiUserToLocal(data);
        setCurrentUser((prev) => ({ ...apiUser, password: prev?.password || '' }));
        setIsAuthenticated(true);
        if (data?.id) setApiToken(getApiToken());
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  // 旧セッションでも、既存の認証情報がサーバーに存在すればAPIセッションを自動復旧する。
  useEffect(() => {
    if (!isAuthenticated || getApiToken() || !currentUser?.password) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await apiRequest('/api/login', {
          method: 'POST',
          body: JSON.stringify({
            schoolName: currentUser.school,
            grade: currentUser.grade,
            className: currentUser.className,
            attendanceNo: String(currentUser.attendanceNumber || ''),
            lastName: currentUser.lastName,
            firstName: currentUser.firstName,
            password: currentUser.password,
          }),
        });
        if (!cancelled && data?.token) setApiToken(data.token);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [isAuthenticated, currentUser.id]);

  // クラウド認証＆全員共有ステート管理
  const [cloudUser, setCloudUser] = useState(null);
  const isRemoteSyncRef = React.useRef(false);
  const hasLoadedCloudRef = React.useRef(false);

  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch {
        // 認証フォールバック
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setCloudUser(u);
    });
    return () => unsubscribe();
  }, []);

  // ゲームのプレイ回数（Firebase Firestoreで全ユーザー共有）
  const [gamePlayCounts, setGamePlayCounts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('nova_game_play_counts') || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const unsubscribers = GAME_CATALOG.map((game) => {
      if (!db) return null;
      return onSnapshot(
        doc(db, 'game_stats', game.id),
        (snap) => {
          const plays = Number(snap.data()?.plays || 0);
          setGamePlayCounts((prev) => ({ ...prev, [game.id]: plays }));
        },
        () => {}
      );
    }).filter(Boolean);

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  const launchGame = async (game) => {
    if (game.status !== 'available') {
      showToast('このゲームは近日公開です');
      return;
    }

    // 先に画面上の数字を更新し、通信失敗時もローカル表示を維持
    setGamePlayCounts((prev) => {
      const next = { ...prev, [game.id]: Number(prev[game.id] || 0) + 1 };
      try {
        localStorage.setItem('nova_game_play_counts', JSON.stringify(next));
      } catch {}
      return next;
    });

    if (db) {
      try {
        await setDoc(
          doc(db, 'game_stats', game.id),
          { plays: increment(1), updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch {
        // Firestore書き込み不可時はローカルカウントを使用
      }
    }

    if (game.id === 'neon-snake-battle' || game.id === 'star-imposter') {
      try {
        // すでにNovaへログイン済みなので、ゲーム起動時に学校名・氏名・パスワードを再入力させない。
        // 現在のBearerトークンが古い場合は apiRequest がHttpOnlyログインCookieへ自動フォールバックする。
        const session = await apiRequest('/api/games/session', {
          method: 'POST',
          body: JSON.stringify({
            gameId: game.id,
            schoolName: currentUser?.school || '',
            grade: currentUser?.grade || '',
            className: currentUser?.className || '',
            attendanceNo: String(currentUser?.attendanceNumber || ''),
            lastName: currentUser?.lastName || '',
            firstName: currentUser?.firstName || '',
            password: currentUser?.password || '',
          }),
        });
        const url = new URL(game.path, window.location.origin);
        if (session?.ticket) url.searchParams.set('gameTicket', session.ticket);
        window.location.href = url.toString();
        return;
      } catch (error) {
        showToast(error?.message || 'オンライン対戦の準備に失敗しました', 'error');
        return;
      }
    }
    window.location.href = game.path;
  };

  // 現在時刻
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // トースト通知
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // --- ホーム画面 ---
  const daysOfWeek = ['日', '月', '火', '水', '木', '金', '土'];
  const todayDayLabel = daysOfWeek[now.getDay()];
  const [selectedDay, setSelectedDay] = useState(todayDayLabel === '日' ? '月' : todayDayLabel);
  const [timetableView, setTimetableView] = useState('plate');
  const [maxPeriods, setMaxPeriods] = useState(6);

  const initialClassKey = getClassTimetableKey(savedState?.currentUser || INITIAL_USER);
  const [timetablesByClass, setTimetablesByClass] = useState(() => {
    if (savedState?.timetablesByClass && typeof savedState.timetablesByClass === 'object') {
      return {
        [initialClassKey]: { ...EMPTY_TIMETABLE },
        ...savedState.timetablesByClass,
      };
    }
    return {
      [initialClassKey]: { ...EMPTY_TIMETABLE },
    };
  });

  const activeClassKey = useMemo(() => getClassTimetableKey(currentUser), [currentUser]);

  const timetable = useMemo(() => {
    return timetablesByClass[activeClassKey] || EMPTY_TIMETABLE;
  }, [timetablesByClass, activeClassKey]);

  const updateActiveClassTimetable = (updater) => {
    setTimetablesByClass((prev) => {
      const currentClassBoard = prev[activeClassKey] || EMPTY_TIMETABLE;
      const nextBoard =
        typeof updater === 'function' ? updater(currentClassBoard) : updater;
      return {
        ...prev,
        [activeClassKey]: nextBoard,
      };
    });
  };

  // 時間割プレート編集モーダル用ステート
  const [editingSlot, setEditingSlot] = useState(null);
  const [plateSubjectInput, setPlateSubjectInput] = useState('');
  const [plateTeacherInput, setPlateTeacherInput] = useState('');
  const [plateRoomInput, setPlateRoomInput] = useState('');
  const [plateColorInput, setPlateColorInput] = useState('gold');
  const [hasScheduleChange, setHasScheduleChange] = useState(false);
  const [changeTypeInput, setChangeTypeInput] = useState('教室変更');
  const [changeNoteInput, setChangeNoteInput] = useState('');

  const [tasks, setTasks] = useState(savedState?.tasks || INITIAL_TASKS);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskIsClassWide, setNewTaskIsClassWide] = useState(false);

  const visibleTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.source === 'CLASS_ADMIN') {
        return (
          (!t.school || t.school === currentUser.school) &&
          (!t.grade || t.grade === currentUser.grade) &&
          (!t.className || t.className === currentUser.className)
        );
      }
      return t.ownerId === currentUser.id;
    });
  }, [tasks, currentUser]);

  // --- トーク画面 ---
  const [rooms, setRooms] = useState(() => {
    if (Array.isArray(savedState?.rooms) && savedState.rooms.length > 0) {
      return savedState.rooms;
    }
    return buildDefaultRoomsForUser(savedState?.currentUser || INITIAL_USER);
  });

  // PCではトークを開いた直後に会話画面を自動表示しない。
  // 一覧から選択したときだけ会話を開く。
  const [activeRoomId, setActiveRoomId] = useState(null);

  useEffect(() => {
    const school = getSchoolKey(currentUser.school);
    const grade = String(currentUser.grade || '').trim();
    const className = normalizeClassName(currentUser.className);
    if (!school || !grade || !className) return;
    const classRoomId = `room-class-${school}-${grade}-${className}`;

    setRooms((prev) => {
      const next = [...prev];
      if (!next.some((r) => r.id === classRoomId)) {
        next.unshift({
          id: classRoomId,
          category: 'school',
          school,
          grade,
          className,
          name: `${grade}${className} クラストーク`,
          subtitle: `${school} • ${grade}${className}専用ルーム`,
          unread: 0,
          hasElection: true,
          note: '※CLASS_ADMINまたは担任教員からの重要な連絡が配信されます',
          messages: [],
        });
      }
      return next;
    });
    setActiveRoomId((prevId) => {
      if (!prevId) return null;
      const exists = rooms.some((r) => r.id === prevId);
      return exists ? prevId : null;
    });
  }, [currentUser.school, currentUser.grade, currentUser.className]);

  // サーバーをTalkの正本にする。クラス/管理者/グループも起動時に同期する。
  useEffect(() => {
    if (!getApiToken()) return undefined;
    let cancelled = false;
    const hydrateServerRooms = async () => {
      try {
        const [classData, classAdminData, gradeAdminData, groupsData] = await Promise.all([
          apiRequest('/api/talks/class'),
          apiRequest('/api/talks/classadmin').catch(() => null),
          apiRequest('/api/talks/gradeadmin').catch(() => null),
          apiRequest('/api/groups').catch(() => []),
        ]);
        if (cancelled) return;
        const next = [];
        const addTalk = (data, category, label) => {
          if (!data?.talk?.id) return;
          next.push({ id:data.talk.id, category, serverRoom:category, school:currentUser.school, grade:currentUser.grade, className:currentUser.className, name:data.talk.name||label, subtitle:label, unread:0, memberIds:data.talk.memberIds||[], messages:(data.messages||[]).map(m=>({...m,senderId:m.from,sender:m.fromName||'メンバー',time:new Date(m.createdAt||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),isMe:String(m.from)===String(currentUser.id)})) });
        };
        addTalk(classData,'class','クラス');
        addTalk(classAdminData,'classadmin','CLASS ADMIN');
        addTalk(gradeAdminData,'gradeadmin','GRADE ADMIN');
        (Array.isArray(groupsData)?groupsData:[]).forEach(g=>next.push({id:'room-group-'+g.id,serverGroupId:g.id,category:'group',school:currentUser.school,name:g.name,subtitle:'グループ',unread:0,memberIds:g.memberIds||[],messages:[]}));
        setRooms(prev=>{ const friends=prev.filter(r=>r.category==='friend'); const merged=[...next,...friends]; const seen=new Set(); return merged.filter(r=>{if(seen.has(r.id))return false;seen.add(r.id);return true;}); });
      } catch {}
    };
    hydrateServerRooms();
    const timer=setInterval(hydrateServerRooms,5000);
    return ()=>{cancelled=true;clearInterval(timer);};
  }, [currentUser.id,currentUser.school,currentUser.grade,currentUser.className]);
  // 1対1トーク履歴はサーバーから取得する。
  useEffect(() => {
    const room = rooms.find((r) => r.id === activeRoomId);
    if (!room || room.category !== 'friend' || room.memberIds?.length !== 2 || !getApiToken()) return undefined;
    const otherId = room.memberIds.find((id) => String(id) !== String(currentUser.id));
    if (!otherId) return undefined;
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiRequest(`/api/chats/${encodeURIComponent(otherId)}`);
        if (cancelled) return;
        const messages = (data.messages || []).map(m => ({...m,senderId:m.from,sender:m.fromName||'メンバー',
          time:new Date(m.createdAt||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),
          isMe:String(m.from)===String(currentUser.id)}));
        setRooms(prev => prev.map(r => r.id===activeRoomId ? {...r,messages,unread:0}:r));
        await apiRequest(`/api/chats/${encodeURIComponent(otherId)}/read`,{method:'POST'}).catch(()=>{});
      } catch {}
    };
    load();
    const timer=setInterval(load,2500);
    return ()=>{cancelled=true;clearInterval(timer);};
  }, [activeRoomId,currentUser.id]);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [friendRequests, setFriendRequests] = useState(savedState?.friendRequests || INITIAL_FRIEND_REQUESTS);
  const [friendSearchResults, setFriendSearchResults] = useState([]);
  const [friendDataReady, setFriendDataReady] = useState(false);
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState([]);

  // 実サーバーのフレンド情報を取得。旧ローカル表示はAPI障害時のフォールバックとして残す。
  useEffect(() => {
    let cancelled = false;
    const token = getApiToken();
    if (!token) return undefined;
    const loadFriendData = async () => {
      try {
        const data = await apiRequest('/api/friend-requests');
        if (cancelled) return;
        const incoming = (data.incoming || []).map((x) => ({
          id: x.id,
          fromUserId: x.from,
          toUserId: x.to,
          name: x.user?.displayName || 'ユーザー',
          gradeClass: `${x.user?.grade ? x.user.grade + '年' : ''}${x.user?.className || ''}`,
          school: x.user?.schoolName || '',
        }));
        setFriendRequests(incoming);
        setFriendDataReady(true);
      } catch {
        if (!cancelled) setFriendDataReady(false);
      }
    };
    loadFriendData();
    const timer = setInterval(loadFriendData, 5000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [currentUser.id]);

  useEffect(() => {
    let cancelled = false;
    if (!getApiToken()) return undefined;
    const loadFriends = async () => {
      try {
        const data = await apiRequest('/api/friends');
        if (cancelled) return;
        const school = getSchoolKey(currentUser.school);
        const nextRooms = (Array.isArray(data) ? data : []).map((u) => ({
          id: `room-friend-${u.id}-${currentUser.id}`,
          category: 'friend',
          school,
          memberIds: [currentUser.id, u.id],
          name: u.displayName || [u.lastName, u.firstName].filter(Boolean).join(' '),
          subtitle: `${u.grade ? u.grade + '年' : ''}${u.className || ''} • 友達`,
          unread: 0,
          messages: [],
        }));
        setRooms((prev) => {
          const nonFriendRooms = prev.filter((r) => r.category !== 'friend');
          const existingFriends = prev.filter((r) => r.category === 'friend');
          const merged = [...nextRooms, ...existingFriends.filter((r) => nextRooms.some((n) => n.id === r.id))];
          const seen = new Set();
          return [...nonFriendRooms, ...merged].filter((r) => {
            if (seen.has(r.id)) return false;
            seen.add(r.id);
            return true;
          });
        });
      } catch {}
    };
    loadFriends();
    const timer = setInterval(loadFriends, 5000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [currentUser.id, currentUser.school]);

  useEffect(() => {
    let cancelled = false;
    const q = friendSearchQuery.trim();
    if (!q) {
      setFriendSearchResults([]);
      return undefined;
    }

    const searchUsers = async () => {
      try {
        let data;
        try {
          data = await apiRequest(`/api/users/search?q=${encodeURIComponent(q)}`);
        } catch (firstError) {
          // 古いログイン状態でAPIトークンが失効している場合は、
          // 現在のアカウントで再ログインしてから検索を再試行する。
          if (!currentUser?.password) throw firstError;
          const login = await apiRequest('/api/login', {
            method: 'POST',
            body: JSON.stringify({
              schoolName: currentUser.school,
              grade: currentUser.grade,
              className: currentUser.className,
              attendanceNo: String(currentUser.attendanceNumber || ''),
              lastName: currentUser.lastName,
              firstName: currentUser.firstName,
              password: currentUser.password,
            }),
          });
          if (login?.token) setApiToken(login.token);
          data = await apiRequest(`/api/users/search?q=${encodeURIComponent(q)}`);
        }
        if (!cancelled) {
          setFriendSearchResults((Array.isArray(data) ? data : []).map((u) => ({
            ...u,
            name: u.displayName || [u.lastName, u.firstName].filter(Boolean).join(' '),
            number: Number(u.attendanceNo || 0),
          })));
        }
      } catch {
        if (!cancelled) setFriendSearchResults([]);
      }
    };

    const timer = setTimeout(searchUsers, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [friendSearchQuery, currentUser.id]);
  const chatEndRef = React.useRef(null);

  // WebRTC 通話
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  useEffect(() => {
    if (!activeCall) {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCall]);

  // --- 設定・管理画面 ---
  const [classmates, setClassmates] = useState(savedState?.classmates || INITIAL_CLASSMATES);

  const schoolMembers = useMemo(() => {
    return classmates.filter(
      (m) => m.status === 'active' && getSchoolKey(m.school) === getSchoolKey(currentUser.school)
    );
  }, [classmates, currentUser.school]);

  const classMembers = useMemo(() => {
    return schoolMembers.filter(
      (m) => (m.grade || '') === currentUser.grade && normalizeClassName(m.className) === normalizeClassName(currentUser.className)
    );
  }, [schoolMembers, currentUser.grade, currentUser.className]);

  // Admin選挙
  const [showElectionModal, setShowElectionModal] = useState(false);
  const [electionVotesByCandidate, setElectionVotesByCandidate] = useState(
    savedState?.electionVotesByCandidate || {}
  );
  const [votedCandidateId, setVotedCandidateId] = useState(savedState?.votedCandidateId || null);
  const [candidateIds, setCandidateIds] = useState(savedState?.candidateIds || ['u-1']);

  const electionCandidates = useMemo(() => {
    return classMembers
      .filter((m) => candidateIds.includes(m.id))
      .map((m) => ({
        id: `cand-${m.id}`,
        userId: m.id,
        name: m.name,
        number: m.number,
        manifesto:
          m.id === currentUser.id
            ? `${currentUser.grade}${currentUser.className}の連絡・時間割・課題共有をサポートします。`
            : `${m.grade || '1年'}${m.className || '5組'} ${m.number}番 立候補者`,
        votes: Number(electionVotesByCandidate[m.id] || 0),
      }));
  }, [classMembers, candidateIds, electionVotesByCandidate, currentUser]);

  const isCandidate = candidateIds.includes(currentUser.id);

  // --- 学習画面 ---
  const [selectedBookId, setSelectedBookId] = useState('target1900');
  const [studyMode, setStudyMode] = useState('quiz');
  const [studyRangeStart, setStudyRangeStart] = useState(1);
  const [studyRangeEnd, setStudyRangeEnd] = useState(5);
  const [studyQuestionLimit, setStudyQuestionLimit] = useState(5);
  const [studyDirection, setStudyDirection] = useState('en-to-ja');
  const [studyOrder, setStudyOrder] = useState('sequential');
  const [studySessionSeed, setStudySessionSeed] = useState(0);
  const [currentWordIdx, setCurrentWordIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [mistakeWordIds, setMistakeWordIds] = useState(savedState?.mistakeWordIds || []);
  const [studyStats, setStudyStats] = useState(savedState?.studyStats || { correct: 0, total: 0 });
  const [wordSearchQuery, setWordSearchQuery] = useState('');

  // --- 予定画面 ---
  const [events, setEvents] = useState(savedState?.events || INITIAL_EVENTS);
  const [selectedDate, setSelectedDate] = useState(() => now.toISOString().slice(0, 10));
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventScope, setNewEventScope] = useState('PERSONAL');
  const [newEventTime, setNewEventTime] = useState('16:00');

  const visibleEvents = useMemo(() => {
    return events.filter((ev) => {
      if (ev.scope === 'PERSONAL') {
        return ev.ownerId === currentUser.id;
      }
      if (ev.scope === 'CLASS') {
        return (
          getSchoolKey(ev.school) === getSchoolKey(currentUser.school) &&
          ev.grade === currentUser.grade &&
          normalizeClassName(ev.className) === normalizeClassName(currentUser.className)
        );
      }
      if (ev.scope === 'GRADE') {
        return (
          getSchoolKey(ev.school) === getSchoolKey(currentUser.school) &&
          ev.grade === currentUser.grade
        );
      }
      if (ev.scope === 'SCHOOL') {
        return getSchoolKey(ev.school) === getSchoolKey(currentUser.school);
      }
      return false;
    });
  }, [events, currentUser]);

  // --- 掲示板画面 ---
  const [boardTab, setBoardTab] = useState('school');
  const [posts, setPosts] = useState(savedState?.posts || INITIAL_POSTS);
  const [showNewPostModal, setShowNewPostModal] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [confirmDeletePostId, setConfirmDeletePostId] = useState(null);

  const visiblePosts = useMemo(() => {
    return posts.filter((p) => {
      if (getSchoolKey(p.school) !== getSchoolKey(currentUser.school)) return false;
      if (p.board === 'school') return true;
      if (p.board === 'grade') return !p.grade || p.grade === currentUser.grade;
      return true;
    });
  }, [posts, currentUser]);

  // --- 設定・管理画面 ---
  const [showAdminPanelModal, setShowAdminPanelModal] = useState(false);
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const [adminStorage, setAdminStorage] = useState(null);
  const [adminStorageLoading, setAdminStorageLoading] = useState(false);
  const [adminStorageError, setAdminStorageError] = useState('');
  useEffect(() => {
    if (!showAdminPanelModal || !isSuperAdmin) return;
    let cancelled = false;
    setAdminStorageLoading(true);
    apiRequest('/api/me')
      .then(() => apiRequest('/api/admin/storage'))
      .then((data) => {
        if (!cancelled) {
          setAdminStorage(data);
          setAdminStorageError('');
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setAdminStorage(null);
          setAdminStorageError(String(error?.message || '保存領域の情報を取得できませんでした'));
        }
      })
      .finally(() => {
        if (!cancelled) setAdminStorageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showAdminPanelModal, isSuperAdmin]);

  const [banTargetMember, setBanTargetMember] = useState(null);
  const [banReasonInput, setBanReasonInput] = useState('');
  const [notifSettings, setNotifSettings] = useState(
    savedState?.notifSettings || {
      messages: true,
      friendRequests: true,
      announcements: true,
      incomingCalls: true,
      callVibration: true,
    }
  );
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);

  // 1年5組25番 谷利 優樹（Live0731_ / Live0731_ha）を常にSUPER_ADMINとして保証
  useEffect(() => {
    if (isSuperAdminAccount(currentUser) && !currentUser.roles.includes('SUPER_ADMIN')) {
      setCurrentUser((prev) => ({
        ...prev,
        roles: Array.from(new Set(['SUPER_ADMIN', 'CLASS_ADMIN', ...(prev.roles || [])])),
      }));
    }

    setClassmates((prev) =>
      prev.map((m) =>
        m.id === currentUser.id ||
        (Number(m.number) === 25 && normalizeName(m.name) === '谷利優樹')
          ? {
              ...m,
              number: 25,
              name: '谷利 優樹',
              status: 'active',
              roles: Array.from(new Set(['SUPER_ADMIN', 'CLASS_ADMIN', ...(m.roles || [])])),
            }
          : m
      )
    );
  }, [
    currentUser.id,
    currentUser.attendanceNumber,
    currentUser.grade,
    currentUser.className,
    currentUser.lastName,
    currentUser.firstName,
    currentUser.roles,
  ]);

  // クラウド共有データ購読（全端末間でリアルタイム同期）
  useEffect(() => {
    if (!db || !cloudUser) return;
    const sharedDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'nova_shared_state', 'global');
    const unsubscribe = onSnapshot(
      sharedDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          isRemoteSyncRef.current = true;
          if (data.timetablesByClass) setTimetablesByClass(data.timetablesByClass);
          if (Array.isArray(data.tasks)) setTasks(data.tasks);
          if (Array.isArray(data.friendRequests)) setFriendRequests(data.friendRequests);
          if (Array.isArray(data.events)) setEvents(data.events);
          if (Array.isArray(data.posts)) setPosts(data.posts);
          // アカウント一覧はNovaサーバーを正本とする。
          // 旧Firebaseのclassmatesを反映すると、過去の重複/ローカルアカウントが
          // 管理者パネルやフレンド検索の表示を上書きしてしまうため同期しない。
          if (data.electionVotesByCandidate) {
            setElectionVotesByCandidate(data.electionVotesByCandidate);
          }
          if (Array.isArray(data.candidateIds)) setCandidateIds(data.candidateIds);
          setTimeout(() => {
            isRemoteSyncRef.current = false;
          }, 120);
        }
        hasLoadedCloudRef.current = true;
      },
      () => {
        hasLoadedCloudRef.current = true;
      }
    );
    return () => unsubscribe();
  }, [cloudUser]);

  // クラウド共有データ書き込み（変更時に全端末へ反映）
  useEffect(() => {
    if (!db || !cloudUser || !hasLoadedCloudRef.current || isRemoteSyncRef.current) return;
    const sharedDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'nova_shared_state', 'global');
    const timer = setTimeout(() => {
      setDoc(
        sharedDocRef,
        {
          timetablesByClass,
          tasks,
          friendRequests,
          events,
          posts,
          electionVotesByCandidate,
          candidateIds,
          updatedAt: Date.now(),
        },
        { merge: true }
      ).catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [
    cloudUser,
    timetablesByClass,
    tasks,
    friendRequests,
    events,
    posts,
    electionVotesByCandidate,
    candidateIds,
  ]);

  // 永続化（端末側のログイン状態・個人学習記録・設定の保持）
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_VERSION,
        JSON.stringify({
          isAuthenticated,
          activeTab,
          currentUser,
          timetablesByClass,
          tasks,
          rooms,
          friendRequests,
          events,
          posts,
          classmates,
          mistakeWordIds,
          studyStats,
          notifSettings,
          electionVotesByCandidate,
          votedCandidateId,
          candidateIds,
        })
      );
    } catch {
      // ストレージ容量超過時は無視
    }
  }, [
    isAuthenticated,
    activeTab,
    currentUser,
    timetablesByClass,
    tasks,
    rooms,
    friendRequests,
    events,
    posts,
    classmates,
    mistakeWordIds,
    studyStats,
    notifSettings,
    electionVotesByCandidate,
    votedCandidateId,
    candidateIds,
  ]);

  const visibleRooms = useMemo(() => {
    const school = getSchoolKey(currentUser.school);
    const grade = currentUser.grade || '1年';
    const className = normalizeClassName(currentUser.className);
    return rooms.filter((r) => {
      if (r.category === 'school') {
        if (getSchoolKey(r.school) !== school) return false;
        if (r.grade && r.className) {
          return r.grade === grade && normalizeClassName(r.className) === className;
        }
        return true;
      }
      if (r.category === 'group') {
        if (getSchoolKey(r.school) !== school) return false;
        return !Array.isArray(r.memberIds) || r.memberIds.includes(currentUser.id);
      }
      if (r.category === 'friend') {
        if (getSchoolKey(r.school) !== school) return false;
        return !Array.isArray(r.memberIds) || r.memberIds.includes(currentUser.id);
      }
      return true;
    });
  }, [rooms, currentUser]);

  const visibleFriendRequests = useMemo(() => {
    const school = getSchoolKey(currentUser.school);
    return friendRequests.filter(
      (req) =>
        (!req.toUserId || req.toUserId === currentUser.id) &&
        (!req.school || getSchoolKey(req.school) === school)
    );
  }, [friendRequests, currentUser]);

  // ログイン処理
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    try {
      const num = Number(loginAttendanceNumber);
      if (!num || !loginPassword.trim()) {
        showToast('出席番号とパスワードを入力してください', 'error');
        return;
      }

      // 本番APIを優先。成功したセッションでフレンド・トーク等のサーバーデータを利用する。
      try {
        const data = await apiRequest('/api/login', {
          method: 'POST',
          body: JSON.stringify({
            schoolName: loginSchool,
            grade: loginGrade,
            className: loginClassName,
            attendanceNo: String(num),
            password: loginPassword.trim(),
          }),
        });
        if (data?.token && data?.user) {
          setApiToken(data.token);
          const apiUser = apiUserToLocal(data.user);
          if (apiUser.lastName && apiUser.firstName) {
            setCurrentUser({ ...apiUser, password: loginPassword.trim() });
            setIsAuthenticated(true);
            setLoginPassword('');
            setActiveTab('home');
            showToast(`${apiUser.lastName} ${apiUser.firstName}さんとしてログインしました`);
            return;
          }
        }
      } catch (error) {
        // ローカルのclassmatesや固定資格情報へのフォールバックは行わない。
        // それを許すと「画面上はログイン済み」なのにサーバーからは未認証、
        // という状態になり、ゲーム起動時だけ認証エラーになる。
        setApiToken('');
        showToast(error?.message || 'サーバーにログインできませんでした。もう一度お試しください', 'error');
        return;
      }
    } catch (error) {
      console.error('NOVA_LOGIN_ERROR', error);
      showToast('ログイン処理でエラーが発生しました。画面を再読み込みしてください。', 'error');
    }
  };
  // 新規登録処理
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    const num = Number(regAttendanceNumber);
    if (!regLastName.trim() || !regFirstName.trim() || !num || !regPassword.trim() || !regPasswordConfirm.trim()) {
      showToast('必須項目をすべて入力してください', 'error');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      showToast('パスワードが一致していません', 'error');
      return;
    }
    if (!regAgreedTerms) {
      showToast('利用規約・プライバシーポリシーに同意してください', 'error');
      return;
    }

    // 本番APIへ登録し、発行された認証トークンを保持する。
    try {
      const data = await apiRequest('/api/register', {
        method: 'POST',
        body: JSON.stringify({
          schoolId: regSchoolId || undefined,
          schoolName: regSchool,
          grade: String(regGrade).replace('年', ''),
          className: regClassName,
          attendanceNo: String(num),
          lastName: regLastName.trim(),
          firstName: regFirstName.trim(),
          password: regPassword.trim(),
          legalConsent: true,
          legalVersion: '1.0',
        }),
      });
      if (data?.token && data?.user) {
        setApiToken(data.token);
        const apiUser = apiUserToLocal(data.user);
        setCurrentUser({ ...apiUser, password: regPassword.trim() });
        setIsAuthenticated(true);
        setRegPassword('');
        setRegPasswordConfirm('');
        setActiveTab('home');
        showToast(`${apiUser.lastName} ${apiUser.firstName}さんを登録しました`);
        return;
      }
    } catch (error) {
      // アカウントは必ずサーバーに保存する。ローカルだけに存在する
      // 「幽霊アカウント」を作ると、別端末の検索・フレンド機能から見えなくなるため、
      // サーバー登録に失敗した場合は登録を完了させない。
      showToast(error?.message || 'サーバー登録に失敗しました。時間をおいて再試行してください。', 'error');
      return;
    }
  };
  // 課題の完了切替
  const toggleTask = (taskId) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t))
    );
  };

  // 新規課題追加
  const handleAddTask = (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const isShared = newTaskIsClassWide && isClassAdmin;
    const newTask = {
      id: `t-${Date.now()}`,
      title: newTaskTitle.trim(),
      subject: isShared ? 'クラス連絡' : '個人タスク',
      due: '次回授業まで',
      source: isShared ? 'CLASS_ADMIN' : 'PERSONAL',
      ownerId: currentUser.id,
      school: currentUser.school,
      grade: currentUser.grade,
      className: currentUser.className,
      completed: false,
    };
    setTasks([newTask, ...tasks]);
    setNewTaskTitle('');
    showToast(
      isShared
        ? `${currentUser.grade}${currentUser.className}全員に課題を配信しました`
        : '個人タスクを追加しました'
    );
  };

  // 時間割プレート編集モーダルを開く
  const openPlateEditor = (day, period) => {
    if (!isClassAdmin) {
      showToast('時間割の変更・編集はCLASS_ADMIN以上の管理者のみ可能です', 'error');
      return;
    }
    const existing = (timetable[day] || []).find((item) => item.period === period) || null;
    setEditingSlot({ day, period, existing });
    setPlateSubjectInput(existing?.subject || '');
    setPlateTeacherInput(existing?.teacher || '');
    setPlateRoomInput(existing?.room || `${currentUser.grade}${currentUser.className}教室`);
    setPlateColorInput(existing?.color || 'gold');
    setHasScheduleChange(Boolean(existing?.change));
    setChangeTypeInput(existing?.change?.type || '教室変更');
    setChangeNoteInput(existing?.change?.note || '');
  };

  // 時間割プレート保存
  const handleSavePlate = (e) => {
    e.preventDefault();
    if (!editingSlot) return;
    if (!plateSubjectInput.trim()) {
      showToast('教科名を入力してください', 'error');
      return;
    }

    const { day, period } = editingSlot;
    const newPlate = {
      period,
      subject: plateSubjectInput.trim(),
      teacher: plateTeacherInput.trim() || '担当未定',
      room: plateRoomInput.trim() || `${currentUser.grade}${currentUser.className}教室`,
      color: plateColorInput,
      change:
        hasScheduleChange && changeNoteInput.trim()
          ? { type: changeTypeInput, note: changeNoteInput.trim() }
          : null,
    };

    updateActiveClassTimetable((prev) => {
      const dayList = prev[day] || [];
      const filtered = dayList.filter((item) => item.period !== period);
      const updated = [...filtered, newPlate].sort((a, b) => a.period - b.period);
      return { ...prev, [day]: updated };
    });

    showToast(
      `${currentUser.grade}${currentUser.className} ${day}曜 ${period}限の「${newPlate.subject}」プレートを保存しました`
    );
    setEditingSlot(null);
  };

  // 時間割プレート削除
  const handleDeletePlate = () => {
    if (!editingSlot) return;
    const { day, period } = editingSlot;
    updateActiveClassTimetable((prev) => ({
      ...prev,
      [day]: (prev[day] || []).filter((item) => item.period !== period),
    }));
    showToast(`${day}曜 ${period}限のプレートを削除しました`);
    setEditingSlot(null);
  };

  const handleClearAllPlates = () => {
    if (!isClassAdmin) {
      showToast('時間割の変更はCLASS_ADMIN以上の管理者のみ可能です', 'error');
      return;
    }
    updateActiveClassTimetable({ ...EMPTY_TIMETABLE });
    showToast(`${currentUser.grade}${currentUser.className}の時間割プレートを白紙にしました`);
  };

  const handleResetDefaultPlates = () => {
    if (!isClassAdmin) {
      showToast('時間割の変更はCLASS_ADMIN以上の管理者のみ可能です', 'error');
      return;
    }
    updateActiveClassTimetable(INITIAL_TIMETABLE);
    showToast(`${currentUser.grade}${currentUser.className}の標準時間割プレートを読み込みました`);
  };

  // メッセージ送信：1対1トークはNovaサーバーを正本にする。
  const handleSendMessage = async (e) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text || !activeRoomId) return;
    const room = rooms.find((r) => r.id === activeRoomId);
    if (!room) return;
    if (room.category === 'friend' && room.memberIds?.length === 2) {
      const otherId = room.memberIds.find((id) => String(id) !== String(currentUser.id));
      if (!otherId) return;
      try {
        const sent = await apiRequest(`/api/chats/${encodeURIComponent(otherId)}`, {
          method: 'POST', body: JSON.stringify({ text }),
        });
        const localMsg = { ...sent, senderId: sent.from, sender: sent.fromName || 'メンバー',
          time: new Date(sent.createdAt || Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),
          isMe: String(sent.from) === String(currentUser.id) };
        setRooms(prev => prev.map(r => r.id === activeRoomId ? {...r, messages:[...(r.messages||[]).filter(m=>m.id!==localMsg.id),localMsg],unread:0}:r));
        setMessageInput('');
      } catch (error) { showToast(error?.message || 'メッセージを送信できませんでした', 'error'); }
      return;
    }
    try {
      let sent;
      if (room.category === 'group' && room.serverGroupId) {
        sent = await apiRequest('/api/groups/' + encodeURIComponent(room.serverGroupId) + '/messages', { method:'POST', body:JSON.stringify({text}) });
      } else if (room.category === 'class' || room.category === 'classadmin' || room.category === 'gradeadmin') {
        sent = await apiRequest('/api/talks/' + encodeURIComponent(room.category) + '/messages', { method:'POST', body:JSON.stringify({text}) });
      } else throw new Error('このトークの送信先が見つかりません');
      const localMsg={...sent,senderId:sent.from,sender:sent.fromName||'メンバー',time:new Date(sent.createdAt||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}),isMe:String(sent.from)===String(currentUser.id)};
      setRooms(prev=>prev.map(r=>r.id===activeRoomId?{...r,messages:[...(r.messages||[]).filter(m=>m.id!==localMsg.id),localMsg],unread:0}:r));
      setMessageInput('');
    } catch(error) { showToast(error?.message || 'メッセージを送信できませんでした','error'); }
  };

  // 送信取り消し
  const handleUnsendMessage = (messageId) => {
    setRooms((prev) =>
      prev.map((r) =>
        r.id === activeRoomId
          ? {
              ...r,
              messages: r.messages.filter((m) => m.id !== messageId),
            }
          : r
      )
    );
    showToast('メッセージの送信を取り消しました');
  };

  // 新規グループ作成
  const handleCreateGroup = (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    const uniqueMemberIds = Array.from(new Set([currentUser.id, ...selectedGroupMemberIds]));
    const memberCount = uniqueMemberIds.length;
    const school = getSchoolKey(currentUser.school);
    const newRoom = {
      id: `room-group-${Date.now()}`,
      category: 'group',
      school,
      memberIds: uniqueMemberIds,
      name: newGroupName.trim(),
      subtitle: `${school} • メンバー ${memberCount}名 • 作成者: ${currentUser.lastName}`,
      unread: 0,
      messages: [
        {
          id: `sys-${Date.now()}`,
          sender: 'Nova システム',
          role: 'STUDENT',
          text: `${currentUser.lastName} ${currentUser.firstName}さんがグループ「${newGroupName.trim()}」を作成しました。`,
          time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
          isMe: false,
        },
      ],
    };
    setRooms((prev) => [...prev, newRoom]);
    setActiveRoomId(newRoom.id);
    setMobileChatOpen(true);
    setNewGroupName('');
    setSelectedGroupMemberIds([]);
    setShowCreateGroupModal(false);
    showToast(`グループ「${newRoom.name}」を作成しました`);
  };

  // フレンド申請の承認・拒否
  const handleFriendRequestAction = async (reqId, accept) => {
    const req = friendRequests.find((r) => r.id === reqId);
    if (!req) return;
    if (!getApiToken()) {
      showToast('サーバーに接続できていないため、フレンド申請を処理できません', 'error');
      return;
    }
    try {
      await apiRequest(`/api/friend-requests/${encodeURIComponent(reqId)}/${accept ? 'accept' : 'reject'}`, { method: 'POST' });
      setFriendRequests((prev) => prev.filter((r) => r.id !== reqId));
      if (accept) {
        const school = getSchoolKey(currentUser.school);
        const newFriendRoom = {
          id: `room-friend-${req.fromUserId || Date.now()}-${currentUser.id}`,
          category: 'friend',
          school,
          memberIds: [currentUser.id, req.fromUserId].filter(Boolean),
          name: req.name,
          subtitle: `${req.gradeClass} • 友達`,
          unread: 0,
          messages: [],
        };
        setRooms((prev) => prev.some((r) => r.id === newFriendRoom.id) ? prev : [...prev, newFriendRoom]);
        showToast(`${req.name}さんのフレンド申請を承認しました`);
      } else {
        showToast('フレンド申請を拒否しました');
      }
    } catch (error) {
      showToast(error.message || 'フレンド申請の処理に失敗しました', 'error');
    }
  };

  // 選挙投票
  const handleVote = (candidate) => {
    if (candidate.userId === currentUser.id) {
      showToast('候補者本人には投票できません', 'error');
      return;
    }
    if (votedCandidateId) {
      showToast('すでに投票済みです', 'error');
      return;
    }
    setElectionVotesByCandidate((prev) => ({
      ...prev,
      [candidate.userId]: Number(prev[candidate.userId] || 0) + 1,
    }));
    setVotedCandidateId(candidate.id);
    showToast(`${candidate.name}さんに投票しました`);
  };

  // 掲示板新規投稿
  const handleCreatePost = (e) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostContent.trim()) return;
    const nowStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const newPost = {
      id: `p-${Date.now()}`,
      board: boardTab,
      school: getSchoolKey(currentUser.school),
      grade: currentUser.grade,
      title: newPostTitle.trim(),
      content: newPostContent.trim(),
      author: `${currentUser.lastName} ${currentUser.firstName}`,
      authorRole: effectiveRoles[0] || 'CLASS_ADMIN',
      date: nowStr,
      pinned: false,
    };
    setPosts([newPost, ...posts]);
    setNewPostTitle('');
    setNewPostContent('');
    setShowNewPostModal(false);
    showToast(`${boardTab === 'school' ? '学校' : '学年'}掲示板に投稿しました`);
  };

  // 掲示板投稿削除
  const handleDeletePost = (postId) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    setConfirmDeletePostId(null);
    showToast('投稿を削除しました');
  };

  // 予定追加
  const handleAddEvent = (e) => {
    e.preventDefault();
    if (!newEventTitle.trim()) return;
    const scope = isAnyAdmin ? newEventScope : 'PERSONAL';
    const created = {
      id: `ev-${Date.now()}`,
      date: selectedDate,
      title: newEventTitle.trim(),
      scope,
      ownerId: currentUser.id,
      school: currentUser.school,
      grade: currentUser.grade,
      className: currentUser.className,
      time: newEventTime,
      note: scope === 'PERSONAL' ? '個人予定' : '管理者配信予定',
    };
    setEvents([...events, created]);
    setNewEventTitle('');
    showToast('予定を登録しました');
  };

  // 学習データ計算
  const currentBook = STUDY_BOOKS[selectedBookId];
  const studyWordList = useMemo(() => {
    let baseList = [];
    if (studyMode === 'mistakes') {
      const allWords = Object.values(STUDY_BOOKS).flatMap((b) => b.words);
      const filtered = allWords.filter((w) => mistakeWordIds.includes(w.id));
      baseList = filtered.length > 0 ? filtered : currentBook.words;
    } else {
      const startIdx = Math.max(0, Math.min(studyRangeStart - 1, currentBook.words.length - 1));
      const endIdx = Math.max(startIdx + 1, Math.min(studyRangeEnd, currentBook.words.length));
      baseList = currentBook.words.slice(startIdx, endIdx);
    }

    let ordered = [...baseList];
    if (studyOrder === 'random') {
      ordered.sort(
        (a, b) =>
          ((a.id * 31 + studySessionSeed) % 17) - ((b.id * 31 + studySessionSeed) % 17)
      );
    }
    return ordered.slice(0, Math.max(1, studyQuestionLimit));
  }, [
    selectedBookId,
    studyMode,
    mistakeWordIds,
    currentBook,
    studyRangeStart,
    studyRangeEnd,
    studyOrder,
    studySessionSeed,
    studyQuestionLimit,
  ]);

  const activeWord = studyWordList[currentWordIdx % studyWordList.length];

  const activeQuizData = useMemo(() => {
    if (!activeWord) return { prompt: '', answer: '', choices: [] };
    if (studyDirection === 'ja-to-en') {
      const otherWords = currentBook.words
        .filter((w) => w.id !== activeWord.id)
        .map((w) => w.word)
        .slice(0, 3);
      const choices = [activeWord.word, ...otherWords].sort();
      return {
        prompt: activeWord.meaning,
        answer: activeWord.word,
        choices,
      };
    }
    return {
      prompt: activeWord.word,
      answer: activeWord.meaning,
      choices: activeWord.choices,
    };
  }, [activeWord, studyDirection, currentBook]);

  const handleQuizAnswer = (choice) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(choice);
    const isCorrect = choice === activeQuizData.answer;
    setStudyStats((prev) => ({
      correct: prev.correct + (isCorrect ? 1 : 0),
      total: prev.total + 1,
    }));
    if (!isCorrect) {
      setMistakeWordIds((prev) => Array.from(new Set([...prev, activeWord.id])));
    } else {
      setMistakeWordIds((prev) => prev.filter((id) => id !== activeWord.id));
    }
  };

  const nextWord = () => {
    setSelectedChoice(null);
    setIsFlipped(false);
    setCurrentWordIdx((prev) => (prev + 1) % studyWordList.length);
  };

  const formattedDate = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日（${todayDayLabel}）`;
  const formattedTime = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  const activeRoom =
    visibleRooms.find((r) => r.id === activeRoomId) ||
    visibleRooms[0] || {
      id: 'empty-room',
      category: 'school',
      name: `${currentUser.grade}${currentUser.className} クラストーク`,
      subtitle: `${currentUser.school}`,
      unread: 0,
      messages: [],
    };
  const totalUnreadCount = visibleRooms.reduce((sum, r) => sum + r.unread, 0);

  useEffect(() => {
    if (activeTab === 'talk' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeTab, activeRoomId, activeRoom?.messages?.length, mobileChatOpen]);

  const classAdminCount = useMemo(() => {
    return classMembers.filter((m) => m.status === 'active' && m.roles.includes('CLASS_ADMIN'))
      .length;
  }, [classMembers]);

  // 管理者コントロールパネルは、端末ローカルの classmates ではなく、
  // 実サーバーのユーザー一覧を正として表示する。
  useEffect(() => {
    if (!showAdminPanelModal || !isSuperAdmin) return undefined;
    let cancelled = false;

    const loginAndGetAdminUsers = async () => {
      // すでにNovaへログイン済みなら、管理者パネルを開くために
      // 学校名・氏名・パスワードをもう一度送信しない。
      // 現在のセッションCookie/APIトークンで本人確認し、そのまま一覧を取得する。
      const me = await apiRequest('/api/me');
      if (me) {
        setCurrentUser((prev) => ({ ...prev, ...apiUserToLocal(me), password: prev.password }));
      }
      return apiRequest('/api/school/users');
    };

    const loadAdminUsers = async () => {
      setAdminUsersLoading(true);
      try {
        let data;
        const token = getApiToken();

        try {
          // まず現在のトークンで取得する。
          data = token ? await apiRequest('/api/school/users') : null;
        } catch (firstError) {
          // 古い/権限のないトークンを捨てて、現在の管理者アカウントで再認証する。
          if (!currentUser?.password) {
            throw new Error(`アカウント一覧取得失敗（再ログイン不可）: ${firstError?.message || '保存されたパスワードがありません'}`);
          }
          try {
            setApiToken('');
            data = await loginAndGetAdminUsers();
          } catch (retryError) {
            throw new Error(`アカウント一覧取得失敗: 初回=${firstError?.message || '認証失敗'} / 再ログイン=${retryError?.message || '不明なエラー'}`);
          }
        }

        // トークンがなかった場合も再ログインして取得する。
        if (!data) {
          data = await loginAndGetAdminUsers();
        }

        if (cancelled) return;
        if (!Array.isArray(data)) throw new Error('アカウント一覧APIの応答形式が不正です');

        const mapped = data.map((u) => ({
          id: u.id,
          school: u.schoolName || u.school || '',
          grade: u.grade ? String(u.grade).replace(/年$/, '') + '年' : '',
          className: u.className || '',
          number: Number(u.attendanceNo || u.attendanceNumber || 0),
          name: u.displayName || [u.lastName, u.firstName].filter(Boolean).join(' '),
          password: '',
          roles: Array.from(new Set([u.role, ...(u.adminRoles || [])].filter((r) => r && r !== 'STUDENT'))),
          status: u.banned ? 'banned' : 'active',
          banReason: u.banReason || '',
        }));
        const uniqueMapped = [];
        const seenUserIds = new Set();
        const seenIdentities = new Set();
        for (const member of mapped) {
          const identityKey = [member.school, member.grade, member.className, member.number, member.name]
            .map((v) => String(v || '').normalize('NFKC').replace(/\\u3000/g, ' ').replace(/\\s+/g, ' ').trim().toLowerCase())
            .join('|');
          if (seenUserIds.has(String(member.id)) || seenIdentities.has(identityKey)) continue;
          seenUserIds.add(String(member.id));
          seenIdentities.add(identityKey);
          uniqueMapped.push(member);
        }
        setClassmates(uniqueMapped);
      } catch (error) {
        // 旧い汎用メッセージを出さず、実際に失敗した理由を表示する。
        showToast(error?.message || 'アカウント一覧取得に失敗しました', 'error');
      } finally {
        if (!cancelled) setAdminUsersLoading(false);
      }
    };

    loadAdminUsers();
    return () => { cancelled = true; };
  }, [showAdminPanelModal, isSuperAdmin, currentUser.id]);

  const handleToggleMemberRole = async (memberId, roleToToggle) => {
    const member = classmates.find((m) => m.id === memberId);
    if (!member) return;
    const hasRole = member.roles.includes(roleToToggle);
    const nextRoles = hasRole
      ? member.roles.filter((r) => r !== roleToToggle)
      : [...member.roles, roleToToggle];

    if (isSuperAdmin && getApiToken()) {
      try {
        const result = await apiRequest('/api/super/users/' + encodeURIComponent(memberId) + '/roles', {
          method: 'POST',
          body: JSON.stringify({ roles: nextRoles }),
        });
        const updated = result?.user;
        if (updated) {
          const mapped = {
            ...member,
            school: updated.schoolName || member.school,
            grade: updated.grade ? String(updated.grade).replace(/年$/, '') + '年' : member.grade,
            className: updated.className || member.className,
            number: Number(updated.attendanceNo || member.number || 0),
            name: updated.displayName || [updated.lastName, updated.firstName].filter(Boolean).join(' '),
            roles: Array.from(new Set([updated.role, ...(updated.adminRoles || [])].filter((r) => r && r !== 'STUDENT'))),
            status: updated.banned ? 'banned' : 'active',
          };
          setClassmates((prev) => prev.map((m) => m.id === memberId ? mapped : m));
          if (memberId === currentUser.id) setCurrentUser((prev) => ({ ...prev, roles: mapped.roles }));
          showToast('権限を更新しました');
          return;
        }
      } catch (error) {
        showToast(error?.message || '権限の更新に失敗しました', 'error');
        return;
      }
    }

    setClassmates((prev) => prev.map((m) => m.id === memberId ? { ...m, roles: nextRoles } : m));
    if (memberId === currentUser.id) setCurrentUser((prev) => ({ ...prev, roles: nextRoles }));
    showToast('権限を更新しました');
  };

  const handleExecuteBan = async (e) => {
    e.preventDefault();
    if (!banTargetMember) return;
    if (banTargetMember.roles.includes('SUPER_ADMIN')) {
      showToast('SUPER_ADMIN自身をBANすることはできません', 'error');
      return;
    }
    const reason = banReasonInput.trim() || '規約違反';
    if (isSuperAdmin && getApiToken()) {
      try {
        const result = await apiRequest('/api/super/users/' + encodeURIComponent(banTargetMember.id) + '/ban', {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        const updated = result?.user;
        setClassmates((prev) => prev.map((m) => m.id === banTargetMember.id ? {
          ...m,
          status: 'banned',
          banReason: updated?.banReason || reason,
          roles: [],
        } : m));
        showToast(`${banTargetMember.name}さんを即時BAN・セッション切断しました`);
      } catch (error) {
        showToast(error?.message || 'BANに失敗しました', 'error');
        return;
      }
    } else {
      setClassmates((prev) => prev.map((m) => m.id === banTargetMember.id ? {
        ...m, status: 'banned', banReason: reason, roles: [],
      } : m));
      showToast(`${banTargetMember.name}さんを即時BAN・セッション切断しました`);
    }
    setBanTargetMember(null);
    setBanReasonInput('');
  };

  // ログイン / 新規登録画面
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#080B12] text-[#F5F5F0] font-sans flex items-center justify-center p-4 relative overflow-hidden">
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute -top-40 -left-40 w-[28rem] h-[28rem] bg-[#16223B]/45 rounded-full blur-3xl" />
          <div className="absolute top-1/3 -right-32 w-96 h-96 bg-[#C5A059]/10 rounded-full blur-3xl" />
        </div>

        {toast && (
          <div className="fixed top-6 right-4 z-50">
            <div
              className={`px-4 py-3 rounded-xl backdrop-blur-xl border shadow-2xl flex items-center gap-2.5 text-sm ${
                toast.type === 'error'
                  ? 'bg-red-950/90 border-red-400/50 text-red-100'
                  : 'bg-[#121929]/95 border-[#D4AF37]/50 text-[#F5F5F0]'
              }`}
            >
              <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>{toast.message}</span>
            </div>
          </div>
        )}

        <div className="relative z-10 w-full max-w-md rounded-2xl bg-[#0F1523]/95 backdrop-blur-xl border border-[#D4AF37]/35 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl border border-[#D4AF37]/60 flex items-center justify-center shadow-lg overflow-hidden bg-[#0B1538]">
              <img src="/icon.svg" alt="Nova" className="block w-full h-full object-cover" draggable="false" />
            </div>
            <h1 className="font-serif tracking-[0.22em] text-xl font-semibold text-[#F5F5F0]">
              NOVA
            </h1>
            <p className="text-xs text-slate-300">山村学園高校 • 学校生活統合プラットフォーム</p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 bg-[#080B12] p-1 rounded-xl border border-white/[0.1]">
            <button
              type="button"
              onClick={() => setAuthScreenMode('login')}
              className={`py-2 rounded-lg text-xs font-medium transition ${
                authScreenMode === 'login'
                  ? 'bg-[#D4AF37] text-[#080B12] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              ログイン
            </button>
            <button
              type="button"
              onClick={() => setAuthScreenMode('register')}
              className={`py-2 rounded-lg text-xs font-medium transition ${
                authScreenMode === 'register'
                  ? 'bg-[#D4AF37] text-[#080B12] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              新規アカウント登録
            </button>
          </div>

          {authScreenMode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="relative">
                <label className="block text-xs text-slate-300 mb-1">学校名</label>
                <input
                  type="text"
                  value={loginSchool}
                  onChange={(e) => { setLoginSchool(e.target.value); setLoginSchoolId(''); }}
                  placeholder="学校名を2文字以上入力"
                  autoComplete="off"
                  className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3.5 py-2 text-xs text-[#F5F5F0] focus:outline-none focus:border-[#D4AF37]"
                  required
                />
                {(loginSchoolSearching || loginSchoolSuggestions.length > 0) && (
                  <div className="absolute z-30 left-0 right-0 mt-1 rounded-xl bg-[#101624] border border-white/[0.12] shadow-2xl overflow-hidden">
                    {loginSchoolSearching && <div className="px-3 py-2 text-[11px] text-slate-500">学校を検索中…</div>}
                    {loginSchoolSuggestions.map((school) => (
                      <button type="button" key={school.id} onClick={() => { setLoginSchool(school.name); setLoginSchoolId(school.id || ''); setLoginSchoolSuggestions([]); }} className="w-full text-left px-3 py-2.5 hover:bg-white/[0.06] border-b border-white/[0.05] last:border-0">
                        <span className="block text-xs text-[#F5F5F0]">{school.name}</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">{school.schoolType || '学校'}{school.location ? ' · ' + school.location : ''}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <datalist id="nova-class-options">
                <option value="1組" />
                <option value="2組" />
                <option value="3組" />
                <option value="4組" />
                <option value="5組" />
              </datalist>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">学年</label>
                  <select
                    value={loginGrade}
                    onChange={(e) => setLoginGrade(e.target.value)}
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-[#F5F5F0]"
                    required
                  >
                    <option value="1年">1年</option>
                    <option value="2年">2年</option>
                    <option value="3年">3年</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">クラス</label>
                  <input
                    type="text"
                    list="nova-class-options"
                    value={loginClassName}
                    onChange={(e) => setLoginClassName(e.target.value)}
                    placeholder="例：1組 / 6組 / EL"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">出席番号</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={loginAttendanceNumber}
                    onChange={(e) => setLoginAttendanceNumber(e.target.value)}
                    placeholder="番号"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-[#F5F5F0] focus:outline-none focus:border-[#D4AF37]"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">パスワード</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="パスワードを入力"
                  className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F5F0] focus:outline-none focus:border-[#D4AF37]"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#080B12] text-xs font-bold hover:bg-[#e5c149] transition shadow-lg"
              >
                ログインする
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="relative">
                <label className="block text-[11px] text-slate-300 mb-1">学校名</label>
                <input
                  type="text"
                  value={regSchool}
                  onChange={(e) => { setRegSchool(e.target.value); setRegSchoolId(''); }}
                  placeholder="学校名を2文字以上入力"
                  autoComplete="off"
                  className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                  required
                />
                {(regSchoolSearching || regSchoolSuggestions.length > 0) && (
                  <div className="absolute z-30 left-0 right-0 mt-1 rounded-xl bg-[#101624] border border-white/[0.12] shadow-2xl overflow-hidden">
                    {regSchoolSearching && <div className="px-3 py-2 text-[11px] text-slate-500">学校を検索中…</div>}
                    {regSchoolSuggestions.map((school) => (
                      <button type="button" key={school.id} onClick={() => { setRegSchool(school.name); setRegSchoolId(school.id || ''); setRegSchoolSuggestions([]); }} className="w-full text-left px-3 py-2.5 hover:bg-white/[0.06] border-b border-white/[0.05] last:border-0">
                        <span className="block text-xs text-[#F5F5F0]">{school.name}</span>
                        <span className="block text-[10px] text-slate-500 mt-0.5">{school.schoolType || '学校'}{school.location ? ' · ' + school.location : ''}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">学年</label>
                  <select
                    value={regGrade}
                    onChange={(e) => setRegGrade(e.target.value)}
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-[#F5F5F0]"
                  >
                    <option value="1年">1年</option>
                    <option value="2年">2年</option>
                    <option value="3年">3年</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">クラス</label>
                  <input
                    type="text"
                    list="nova-class-options"
                    value={regClassName}
                    onChange={(e) => setRegClassName(e.target.value)}
                    placeholder="例：1組 / 6組 / EL"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">出席番号</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={regAttendanceNumber}
                    onChange={(e) => setRegAttendanceNumber(e.target.value)}
                    placeholder="番号"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-2.5 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">姓</label>
                  <input
                    type="text"
                    value={regLastName}
                    onChange={(e) => setRegLastName(e.target.value)}
                    placeholder="例：山田"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">名</label>
                  <input
                    type="text"
                    value={regFirstName}
                    onChange={(e) => setRegFirstName(e.target.value)}
                    placeholder="例：太郎"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">パスワード</label>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="パスワードを設定"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1">パスワード（確認）</label>
                  <input
                    type="password"
                    value={regPasswordConfirm}
                    onChange={(e) => setRegPasswordConfirm(e.target.value)}
                    placeholder="もう一度入力"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regAgreedTerms}
                  onChange={(e) => setRegAgreedTerms(e.target.checked)}
                  className="rounded border-slate-500 bg-slate-800 text-[#D4AF37]"
                />
                <span>利用規約・プライバシーポリシーに同意する</span>
              </label>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#080B12] text-xs font-bold hover:bg-[#e5c149] transition shadow-lg"
              >
                アカウントを登録して開始
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#080B12] text-[#F5F5F0] font-sans selection:bg-[#C5A059]/30 selection:text-[#F5F5F0] pb-28"><style>{`
.nova-talk-shell{display:grid;grid-template-columns:320px minmax(0,1fr);height:560px;width:100%;max-width:1100px;margin:0 auto;}
.nova-talk-list{width:320px;min-width:320px;}
.nova-talk-chat{min-width:0;}
.nova-talk-empty{display:flex;align-items:center;justify-content:center;color:#64748b;font-size:13px;border-left:1px solid rgba(255,255,255,.07);}
.nova-game-card{max-width:1100px;margin:0 auto;}
@media (max-width:900px){
  .nova-talk-shell{display:block;height:calc(100vh - 9rem);min-height:420px;max-height:none;}
  .nova-talk-list{width:100%;min-width:0;height:100%;border-right:0;}
  .nova-talk-shell.chat-open .nova-talk-list{display:none;}
  .nova-talk-shell:not(.chat-open) .nova-talk-chat,
  .nova-talk-shell:not(.chat-open) .nova-talk-empty{display:none;}
  .nova-talk-shell.chat-open .nova-talk-chat{display:flex;height:100%;}
  .nova-talk-shell.chat-open .nova-talk-empty{display:none;}
}
@media (min-width:901px){
  .nova-talk-shell .nova-talk-list{display:flex!important;}
  .nova-talk-shell .nova-talk-chat{display:flex!important;}
  .nova-talk-shell:not(.chat-open) .nova-talk-chat{display:none!important;}
  .nova-talk-shell:not(.chat-open) .nova-talk-empty{display:flex;}
}
`}</style>
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[28rem] h-[28rem] bg-[#16223B]/45 rounded-full blur-3xl" />
        <div className="absolute top-1/3 -right-32 w-96 h-96 bg-[#C5A059]/7 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-1/4 w-[36rem] h-72 bg-[#101829]/80 rounded-full blur-3xl" />
      </div>

      {toast && (
        <div className="fixed top-20 right-4 z-50">
          <div
            className={`px-4 py-3 rounded-xl backdrop-blur-xl border shadow-2xl flex items-center gap-2.5 text-sm ${
              toast.type === 'error'
                ? 'bg-red-950/90 border-red-400/50 text-red-100'
                : 'bg-[#121929]/95 border-[#D4AF37]/50 text-[#F5F5F0]'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* ヘッダー */}
      <header className="sticky top-0 z-30 bg-[#080B12]/90 backdrop-blur-xl border-b border-white/[0.1]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1E2942] to-[#0E1422] border border-[#D4AF37]/50 flex items-center justify-center shadow-inner shrink-0">
              <span className="text-[#D4AF37] font-serif text-lg font-semibold tracking-wider">N</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-serif tracking-[0.18em] text-base font-semibold text-[#F5F5F0]">
                  NOVA
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.12] text-[#E2E8F0] truncate">
                  {currentUser.school} {currentUser.grade}
                  {currentUser.className}
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                出席番号 {currentUser.attendanceNumber}番 • {currentUser.lastName}{' '}
                {currentUser.firstName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5">
              {effectiveRoles.length > 0 ? (
                effectiveRoles.map((r) => <RoleBadge key={r} role={r} />)
              ) : (
                <RoleBadge role="STUDENT" />
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsAuthenticated(false);
                setAuthScreenMode('login');
                showToast('ログアウトしました');
              }}
              title="ログアウト"
              className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-slate-300 hover:text-white transition"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* メインコンテンツ領域 */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {activeTab === 'home' && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] px-6 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#D4AF37] mb-1">
                  {currentUser.school} • {currentUser.grade}
                  {currentUser.className}
                </p>
                <h1 className="text-xl sm:text-2xl font-normal text-[#F5F5F0] tracking-wide">
                  {formattedDate}
                </h1>
              </div>
              <div className="flex items-center gap-2.5 bg-[#080B12]/60 px-4 py-2.5 rounded-xl border border-white/[0.08] self-start sm:self-auto">
                <Clock className="w-4 h-4 text-[#D4AF37]" />
                <span className="text-2xl sm:text-3xl font-normal tracking-wider font-mono text-[#F5F5F0]">
                  {formattedTime}
                </span>
              </div>
            </section>

            {/* 時間割セクション */}
            <section className="rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-6 bg-[#D4AF37] rounded-full" />
                  <div>
                    <h2 className="text-base sm:text-lg font-medium tracking-wide text-[#F5F5F0]">
                      時間割プレートボード（{currentUser.grade}
                      {currentUser.className}連動）
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {isClassAdmin
                        ? `${currentUser.school} ${currentUser.grade}${currentUser.className}の専用時間割です。コマをタップすると教科名・担当教員・教室/場所・色・授業変更を編集できます`
                        : `${currentUser.grade}${currentUser.className}の時間割を表示しています（編集はCLASS_ADMINのみ可能）`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-[#080B12] p-1 border border-white/[0.1]">
                    <button
                      type="button"
                      onClick={() => setTimetableView('day')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                        timetableView === 'day'
                          ? 'bg-[#D4AF37] text-[#080B12] font-semibold'
                          : 'text-slate-300 hover:text-[#F5F5F0]'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>1日表示</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimetableView('plate')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center gap-1.5 ${
                        timetableView === 'plate'
                          ? 'bg-[#D4AF37] text-[#080B12] font-semibold'
                          : 'text-slate-300 hover:text-[#F5F5F0]'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>一週間表示</span>
                    </button>
                  </div>

                  {timetableView === 'plate' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setMaxPeriods(maxPeriods === 6 ? 7 : 6)}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-slate-200 transition"
                      >
                        {maxPeriods === 6 ? '+ 7限を表示' : '6限表示に戻す'}
                      </button>
                      {isClassAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={handleClearAllPlates}
                            className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-slate-200 transition flex items-center gap-1"
                          >
                            <Eraser className="w-3.5 h-3.5 text-slate-300" />
                            <span>白紙にする</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleResetDefaultPlates}
                            className="px-3 py-1.5 rounded-xl bg-[#C5A059]/15 hover:bg-[#C5A059]/25 border border-[#D4AF37]/35 text-xs text-[#F2D272] transition flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>標準時間割を読込</span>
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {timetableView === 'plate' ? (
                <div className="overflow-x-auto pb-2">
                  <div className="min-w-[760px]">
                    <div className="grid grid-cols-[54px_repeat(6,1fr)] gap-2 mb-2">
                      <div className="text-center text-xs font-medium text-slate-400 py-2">
                        時限
                      </div>
                      {['月', '火', '水', '木', '金', '土'].map((day) => {
                        const isToday = day === todayDayLabel;
                        return (
                          <div
                            key={day}
                            className={`text-center py-2 rounded-xl text-xs font-semibold tracking-wider border ${
                              isToday
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37]/60 text-[#F5E6B8]'
                                : 'bg-[#080B12]/70 border-white/[0.08] text-slate-200'
                            }`}
                          >
                            {day}曜{' '}
                            {isToday && <span className="ml-1 text-[10px] text-[#D4AF37]">●今日</span>}
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-2">
                      {Array.from({ length: maxPeriods }, (_, idx) => idx + 1).map((period) => (
                        <div
                          key={period}
                          className="grid grid-cols-[54px_repeat(6,1fr)] gap-2 items-stretch"
                        >
                          <div className="rounded-xl bg-[#080B12]/70 border border-white/[0.08] flex flex-col items-center justify-center py-2">
                            <span className="text-sm font-semibold text-[#D4AF37] font-mono">
                              {period}
                            </span>
                            <span className="text-[10px] text-slate-400">限</span>
                          </div>

                          {['月', '火', '水', '木', '金', '土'].map((day) => {
                            const lesson = (timetable[day] || []).find(                              (item) => item.period === period
                            );                            const colorTheme = PLATE_COLORS[lesson?.color] || PLATE_COLORS.gold;

                            if (!lesson) {
                              return isClassAdmin ? (
                                <button
                                  type="button"
                                  key={`${day}-${period}`}
                                  onClick={() => openPlateEditor(day, period)}
                                  className="min-h-[82px] rounded-xl border border-dashed border-white/[0.12] bg-white/[0.015] hover:bg-white/[0.05] hover:border-[#D4AF37]/50 transition flex flex-col items-center justify-center gap-1 group p-2"
                                >
                                  <Plus className="w-4 h-4 text-slate-500 group-hover:text-[#D4AF37] transition" />
                                  <span className="text-[11px] text-slate-500 group-hover:text-slate-300">
                                    プレート追加
                                  </span>
                                </button>
                              ) : (
                                <div
                                  key={`${day}-${period}`}
                                  className="min-h-[82px] rounded-xl border border-white/[0.05] bg-white/[0.01] flex items-center justify-center p-2"
                                >
                                  <span className="text-[11px] text-slate-600">—</span>
                                </div>
                              );
                            }

                            return (
                              <div
                                key={`${day}-${period}`}
                                onClick={() => isClassAdmin && openPlateEditor(day, period)}
                                className={`min-h-[82px] rounded-xl border text-left p-2.5 transition relative overflow-hidden flex flex-col justify-between group shadow-md ${colorTheme.bg} ${colorTheme.border} ${
                                  isClassAdmin
                                    ? 'cursor-pointer hover:brightness-110 hover:scale-[1.01]'
                                    : 'cursor-default'
                                }`}
                              >
                                <div
                                  className={`absolute left-0 top-0 bottom-0 w-1 ${colorTheme.accent}`}
                                />
                                <div className="pl-1.5 space-y-1">
                                  <div className="flex items-start justify-between gap-1">
                                    <p
                                      className={`text-xs font-semibold leading-snug line-clamp-2 ${colorTheme.text}`}
                                    >
                                      {lesson.subject}
                                    </p>
                                    {isClassAdmin && (
                                      <Edit3 className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition shrink-0 mt-0.5" />
                                    )}
                                  </div>
                                  {lesson.change && (
                                    <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-500/25 text-amber-200 border border-amber-400/50">
                                      {lesson.change.type}
                                    </span>
                                  )}
                                </div>
                                <div className="pl-1.5 pt-1.5 flex items-center justify-between gap-1 text-[11px] text-slate-300">
                                  <span className="truncate">{lesson.room}</span>
                                  <span className="text-[10px] text-slate-400 truncate max-w-[55%]">
                                    {lesson.teacher}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedDay(todayDayLabel === '日' ? '月' : todayDayLabel)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#C5A059]/20 text-[#F2D272] border border-[#D4AF37]/40 hover:bg-[#C5A059]/30 transition mr-1"
                      >
                        今日
                      </button>
                      {['月', '火', '水', '木', '金', '土', '日'].map((day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className={`w-9 h-9 rounded-xl text-xs font-medium transition ${
                            selectedDay === day
                              ? 'bg-[#D4AF37] text-[#080B12] font-bold shadow'
                              : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] hover:text-[#F5F5F0]'
                          }`}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                    {isClassAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          openPlateEditor(selectedDay, (timetable[selectedDay]?.length || 0) + 1)
                        }
                        className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs text-slate-200 flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>{selectedDay}曜にコマ追加</span>
                      </button>
                    )}
                  </div>

                  {timetable[selectedDay]?.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {timetable[selectedDay].map((lesson) => {
                        const colorTheme = PLATE_COLORS[lesson.color] || PLATE_COLORS.gold;
                        return (
                          <div
                            key={lesson.period}
                            onClick={() => isClassAdmin && openPlateEditor(selectedDay, lesson.period)}
                            className={`p-4 rounded-xl border transition flex items-center justify-between gap-3 relative overflow-hidden ${colorTheme.bg} ${colorTheme.border} ${
                              isClassAdmin ? 'cursor-pointer hover:brightness-110' : 'cursor-default'
                            }`}
                          >
                            <div
                              className={`absolute left-0 top-0 bottom-0 w-1.5 ${colorTheme.accent}`}
                            />
                            <div className="flex items-center gap-3.5 min-w-0 pl-1">
                              <div className="w-10 h-10 rounded-xl bg-[#080B12]/70 border border-white/[0.1] flex flex-col items-center justify-center shrink-0">
                                <span className="text-[10px] text-slate-400 leading-none">限</span>
                                <span className="text-sm font-bold text-[#D4AF37] leading-tight">
                                  {lesson.period}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className={`font-semibold text-sm truncate ${colorTheme.text}`}>
                                    {lesson.subject}
                                  </p>
                                  {lesson.change && (
                                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-500/25 text-amber-200 border border-amber-400/50">
                                      {lesson.change.type}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-200 mt-1 truncate">
                                  {lesson.teacher} • {lesson.room}
                                </p>
                                {lesson.change && (
                                  <p className="text-xs text-amber-200 mt-1">※ {lesson.change.note}</p>
                                )}
                              </div>
                            </div>
                            {isClassAdmin && <Edit3 className="w-4 h-4 text-slate-400 shrink-0" />}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="py-10 text-center text-sm text-slate-300 bg-white/[0.02] rounded-xl border border-white/[0.08]">
                      {selectedDay}曜日の時間割プレートは登録されていません
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 下段3カラム */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <section className="lg:col-span-1 rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] p-5 sm:p-6 flex flex-col justify-between shadow-xl">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-1.5 h-4 bg-[#D4AF37] rounded-full" />
                      <h3 className="text-sm font-semibold text-[#F5F5F0]">未完了の課題</h3>
                    </div>
                    <span className="text-xs font-medium text-[#F2D272] bg-[#C5A059]/15 border border-[#D4AF37]/30 px-2.5 py-0.5 rounded-full">
                      残り {visibleTasks.filter((t) => !t.completed).length}件
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {visibleTasks.map((task) => (
                      <div
                        key={task.id}
                        onClick={() => toggleTask(task.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
                          task.completed
                            ? 'bg-white/[0.01] border-white/[0.05] opacity-55'
                            : 'bg-[#141C2E]/80 border-white/[0.1] hover:border-[#D4AF37]/45'
                        }`}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-medium leading-relaxed ${
                              task.completed ? 'line-through text-slate-400' : 'text-[#F5F5F0]'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-[11px] text-slate-300">{task.due}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-white/[0.07] text-slate-200">
                              {task.source === 'PERSONAL' ? '個人' : 'Admin配信'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleAddTask} className="mt-4 pt-4 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="課題を追加..."
                      className="flex-1 bg-[#080B12]/80 border border-white/[0.12] rounded-xl px-3 py-2 text-xs text-[#F5F5F0] placeholder-slate-400 focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#080B12] text-xs font-semibold hover:bg-[#e5c149] transition"
                    >
                      追加
                    </button>
                  </div>
                  {isClassAdmin && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newTaskIsClassWide}
                        onChange={(e) => setNewTaskIsClassWide(e.target.checked)}
                        className="rounded border-slate-500 bg-slate-800 text-[#D4AF37]"
                      />
                      <span>
                        CLASS_ADMINとして{currentUser.grade}
                        {currentUser.className}全員に配信
                      </span>
                    </label>
                  )}
                </form>
              </section>

              <section className="lg:col-span-1 rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] p-5 sm:p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-1.5 h-4 bg-[#D4AF37] rounded-full" />
                    <h3 className="text-sm font-semibold text-[#F5F5F0]">未読トーク</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('talk')}
                    className="text-xs font-medium text-[#F2D272] hover:underline"
                  >
                    すべて見る
                  </button>
                </div>

                <div className="space-y-2.5">
                  {visibleRooms
                    .filter((r) => r.unread > 0)
                    .map((room) => {
                      const lastMsg = room.messages[room.messages.length - 1];
                      return (
                        <div
                          key={room.id}
                          onClick={() => {
                            setActiveRoomId(room.id);
                            setMobileChatOpen(true);
                            setActiveTab('talk');
                          }}
                          className="p-3.5 rounded-xl bg-[#141C2E]/80 border border-white/[0.1] hover:border-[#D4AF37]/45 cursor-pointer transition"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#F5F5F0] truncate">{room.name}</p>
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#D4AF37] text-[#080B12]">
                              {room.unread}
                            </span>
                          </div>
                          {lastMsg && (
                            <p className="text-xs text-slate-300 truncate mt-1.5">
                              {lastMsg.sender}: {lastMsg.text}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  {visibleRooms.filter((r) => r.unread > 0).length === 0 && (
                    <p className="text-xs text-slate-300 py-6 text-center">未読メッセージはありません</p>
                  )}
                </div>
              </section>

              <section className="lg:col-span-1 rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] p-5 sm:p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-1.5 h-4 bg-[#D4AF37] rounded-full" />
                    <h3 className="text-sm font-semibold text-[#F5F5F0]">お知らせ</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('board')}
                    className="text-xs font-medium text-[#F2D272] hover:underline"
                  >
                    掲示板へ
                  </button>
                </div>

                <div className="space-y-2.5">
                  {visiblePosts.slice(0, 3).map((post) => (
                    <div
                      key={post.id}
                      onClick={() => {
                        setBoardTab(post.board);
                        setActiveTab('board');
                      }}
                      className="p-3.5 rounded-xl bg-[#141C2E]/80 border border-white/[0.1] hover:border-[#D4AF37]/45 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#C5A059]/20 text-[#F2D272]">
                          {post.board === 'school' ? '学校' : '学年'}
                        </span>
                        <span className="text-[11px] text-slate-300">{post.date.split(' ')[0]}</span>
                      </div>
                      <p className="text-xs font-medium text-[#F5F5F0] line-clamp-2 leading-relaxed">
                        {post.title}
                      </p>
                    </div>
                  ))}
                  {visiblePosts.length === 0 && (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      まだお知らせはありません
                    </p>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === 'talk' && (
          <div className={`nova-talk-shell relative rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] overflow-hidden shadow-2xl w-full mx-auto h-[560px] max-h-[calc(100vh-13rem)] min-h-[420px]${activeRoomId ? ' chat-open' : ''}`}>
            <div
              className="nova-talk-list border-r border-white/[0.08] flex flex-col bg-[#0A0E18]/60"
            >
              <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F5F5F0]">トーク一覧</h2>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-5">
                <div>
                  <p className="px-2 text-[11px] font-semibold tracking-wider text-[#D4AF37] uppercase mb-1.5">
                    1. 学校（クラス・管理）
                  </p>
                  <div className="space-y-1">
                    {visibleRooms
                      .filter((r) => r.category === 'school')
                      .map((room) => (
                        <button
                          type="button"
                          key={room.id}
                          onClick={() => {
                            setActiveRoomId(room.id);
                            setMobileChatOpen(true);
                            setRooms((prev) =>
                              prev.map((item) => (item.id === room.id ? { ...item, unread: 0 } : item))
                            );
                          }}
                          className={`w-full text-left p-2.5 rounded-xl transition flex items-center justify-between gap-2 ${
                            activeRoomId === room.id
                              ? 'bg-[#C5A059]/20 border border-[#D4AF37]/45'
                              : 'hover:bg-white/[0.04] border border-transparent'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F5F5F0] truncate">{room.name}</p>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {room.subtitle}
                            </p>
                          </div>
                          {room.unread > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#D4AF37] text-[#080B12] shrink-0">
                              {room.unread}
                            </span>
                          )}
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <div className="px-2 flex items-center justify-between mb-1.5">
                    <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                      2. グループ
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowCreateGroupModal(true)}
                      className="text-[11px] text-[#D4AF37] hover:underline flex items-center gap-0.5 font-medium"
                    >
                      <Plus className="w-3 h-3" />
                      <span>作成</span>
                    </button>
                  </div>
                  <div className="space-y-1">
                    {visibleRooms
                      .filter((r) => r.category === 'group')
                      .map((room) => (
                        <button
                          type="button"
                          key={room.id}
                          onClick={() => {
                            setActiveRoomId(room.id);
                            setMobileChatOpen(true);
                            setRooms((prev) =>
                              prev.map((item) => (item.id === room.id ? { ...item, unread: 0 } : item))
                            );
                          }}
                          className={`w-full text-left p-2.5 rounded-xl transition flex items-center justify-between gap-2 ${
                            activeRoomId === room.id
                              ? 'bg-[#C5A059]/20 border border-[#D4AF37]/45'
                              : 'hover:bg-white/[0.04] border border-transparent'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F5F5F0] truncate">{room.name}</p>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {room.subtitle}
                            </p>
                          </div>
                          {room.unread > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#D4AF37] text-[#080B12] shrink-0">
                              {room.unread}
                            </span>
                          )}
                        </button>
                      ))}
                    {visibleRooms.filter((r) => r.category === 'group').length === 0 && (
                      <p className="px-2 text-[11px] text-slate-500">
                        グループはまだありません（「作成」から作成可能）
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <p className="px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
                    3. 友達
                  </p>
                  <div className="px-1 mb-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={friendSearchQuery}
                        onChange={(e) => setFriendSearchQuery(e.target.value)}
                        placeholder="同校の生徒を検索・友達追加..."
                        className="w-full bg-[#080B12]/80 border border-white/[0.1] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#F5F5F0] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    {visibleRooms
                      .filter(
                        (r) => r.category === 'friend' && r.name.includes(friendSearchQuery)
                      )
                      .map((room) => (
                        <button
                          type="button"
                          key={room.id}
                          onClick={() => {
                            setActiveRoomId(room.id);
                            setMobileChatOpen(true);
                          }}
                          className={`w-full text-left p-2.5 rounded-xl transition flex items-center justify-between gap-2 ${
                            activeRoomId === room.id
                              ? 'bg-[#C5A059]/20 border border-[#D4AF37]/45'
                              : 'hover:bg-white/[0.04] border border-transparent'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#F5F5F0] truncate">{room.name}</p>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {room.subtitle}
                            </p>
                          </div>
                        </button>
                      ))}
                    {friendSearchResults
                      .filter((m) =>
                        m.id !== currentUser.id &&
                        !visibleRooms.some((r) => r.category === 'friend' && r.memberIds?.includes(m.id))
                      )
                      .map((candidate) => (
                        <div
                          key={candidate.id}
                          className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#F5F5F0] truncate">
                              {candidate.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {candidate.grade || '1年'}
                              {candidate.className || '5組'} {candidate.number}番
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!getApiToken()) {
                                showToast('サーバーに接続できていないため、フレンド申請を送れません', 'error');
                                return;
                              }
                              try {
                                const result = await apiRequest(`/api/friends/${encodeURIComponent(candidate.id)}`, { method: 'POST' });
                                if (result?.pending) {
                                  showToast(`${candidate.name}さんにフレンド申請を送りました`);
                                } else if (result?.accepted) {
                                  showToast(`${candidate.name}さんと友達になりました`);
                                }
                                setFriendSearchResults((prev) => prev.filter((m) => m.id !== candidate.id));
                              } catch (error) {
                                showToast(error.message || 'フレンド申請に失敗しました', 'error');
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#080B12] text-[10px] font-semibold shrink-0"
                          >
                            友達追加
                          </button>
                        </div>
                      ))}
                  </div>
                </div>

                <div>
                  <p className="px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase mb-1.5">
                    4. フレンド申請 ({visibleFriendRequests.length})
                  </p>
                  <div className="space-y-1.5">
                    {visibleFriendRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#F5F5F0] truncate">{req.name}</p>
                          <p className="text-[10px] text-slate-400">{req.gradeClass}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleFriendRequestAction(req.id, true)}
                            className="p-1.5 rounded-lg bg-[#D4AF37] text-[#07090F] hover:bg-[#e5c149]"
                            title="承認"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFriendRequestAction(req.id, false)}
                            className="p-1.5 rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]"
                            title="拒否"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {visibleFriendRequests.length === 0 && (
                      <p className="px-2 text-[11px] text-slate-500">新しい申請はありません</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {activeRoomId ? (
              <div className="nova-talk-chat flex-1 min-w-0 flex flex-col bg-[#0B0F1A]/95 backdrop-blur-xl">
              <div className="p-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileChatOpen(false)}
                    className="md:hidden px-2.5 py-1.5 rounded-lg bg-white/[0.06] border border-white/[0.1] text-slate-200 hover:bg-white/[0.12] shrink-0 flex items-center gap-1.5 text-xs"
                    title="トーク一覧に戻る"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>戻る</span>
                  </button>
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium text-[#F5F5F0] truncate">{activeRoom.name}</h3>
                    <p className="text-[11px] text-slate-400 truncate">{activeRoom.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeRoom.hasElection && classAdminCount === 0 && (
                    <button
                      type="button"
                      onClick={() => setShowElectionModal(true)}
                      className="px-3 py-1.5 rounded-lg bg-[#C5A059]/15 border border-[#C5A059]/40 text-[#D4AF37] text-xs font-medium hover:bg-[#C5A059]/25 transition flex items-center gap-1.5"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>CLASS_ADMIN選挙</span>
                    </button>
                  )}

                  {(activeRoom.category === 'friend' || activeRoom.category === 'group') && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveCall({ type: 'audio', target: activeRoom.name, status: 'connected' })
                        }
                        className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 transition"
                        title="音声通話"
                      >
                        <Phone className="w-4 h-4 text-[#D4AF37]" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveCall({ type: 'video', target: activeRoom.name, status: 'connected' })
                        }
                        className="p-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 transition"
                        title="ビデオ通話"
                      >
                        <Video className="w-4 h-4 text-[#D4AF37]" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {activeRoom.note && (
                <div className="px-4 py-2 bg-[#C5A059]/10 border-b border-[#C5A059]/20 text-[11px] text-[#D4AF37]">
                  {activeRoom.note}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {activeRoom.messages.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-10">
                    まだメッセージはありません。最初のメッセージを送信しましょう。
                  </p>
                )}
                {activeRoom.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${(String(msg.senderId || '') === String(currentUser.id) || msg.isMe === true) ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[11px] text-slate-400">{msg.sender}</span>
                      {msg.role && msg.role !== 'STUDENT' && <RoleBadge role={msg.role} />}
                    </div>
                    <div
                      className={`max-w-[80%] sm:max-w-md px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        (String(msg.senderId || '') === String(currentUser.id) || msg.isMe === true)
                          ? 'bg-gradient-to-br from-[#C5A059] to-[#A8843E] text-[#07090F] font-medium rounded-tr-sm shadow-lg'
                          : 'bg-[#151C2E] border border-white/[0.07] text-[#F5F5F0] rounded-tl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] text-slate-500">{msg.time}</span>
                      {(String(msg.senderId || '') === String(currentUser.id) || msg.isMe === true) ? (
                        <button
                          type="button"
                          onClick={() => handleUnsendMessage(msg.id)}
                          className="text-[10px] text-slate-500 hover:text-amber-300 transition"
                        >
                          送信取り消し
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            showToast('このメッセージを管理者（SCHOOL_ADMIN / SUPER_ADMIN）に通報しました')
                          }
                          className="text-[10px] text-slate-500 hover:text-red-400 transition"
                        >
                          通報
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendMessage}
                className="p-3 sm:p-4 border-t border-white/[0.07] bg-[#090D16]/80 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder={`${activeRoom.name} にメッセージを送信...`}
                  className="flex-1 bg-white/[0.04] border border-white/[0.08] rounded-xl px-4 py-2.5 text-sm text-[#F5F5F0] placeholder-slate-500 focus:outline-none focus:border-[#C5A059]/50"
                />
                <button
                  type="submit"
                  className="p-2.5 rounded-xl bg-[#D4AF37] text-[#07090F] hover:bg-[#e5c149] transition shadow-lg"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
              </div>
            ) : (
              <div className="nova-talk-empty bg-[#0B0F1A]/95">
                トークを選択してください
              </div>
            )}
          </div>
        )}

        {activeTab === 'study' && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {Object.values(STUDY_BOOKS).map((book) => {
                const active = selectedBookId === book.id;
                return (
                  <button
                    type="button"
                    key={book.id}
                    onClick={() => {
                      setSelectedBookId(book.id);
                      setCurrentWordIdx(0);
                      setSelectedChoice(null);
                      setIsFlipped(false);
                    }}
                    className={`p-4 rounded-2xl border text-left transition ${
                      active
                        ? 'bg-gradient-to-br from-[#182136] to-[#0D121F] border-[#D4AF37] shadow-lg shadow-[#D4AF37]/5'
                        : 'bg-[#0D121F]/70 border-white/[0.07] hover:border-white/[0.15]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <BookOpen
                        className={`w-4 h-4 ${active ? 'text-[#D4AF37]' : 'text-slate-400'}`}
                      />
                      <span className="text-[10px] text-slate-400">全{book.totalWords}語</span>
                    </div>
                    <p className="text-sm font-medium text-[#F5F5F0] truncate">{book.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{book.category}</p>
                  </button>
                );
              })}
            </section>

            <section className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-white/[0.07]">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: 'quiz', label: '4択問題' },
                    { id: 'flashcard', label: 'フラッシュカード' },
                    { id: 'mistakes', label: `間違えた問題の復習 (${mistakeWordIds.length})` },
                    { id: 'search', label: '単語検索' },
                  ].map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => {
                        setStudyMode(m.id);
                        setCurrentWordIdx(0);
                        setSelectedChoice(null);
                        setIsFlipped(false);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition ${
                        studyMode === m.id
                          ? 'bg-[#D4AF37] text-[#07090F] font-semibold'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="text-xs text-slate-400">
                  本日の正答率:{' '}
                  <span className="text-[#D4AF37] font-semibold">
                    {studyStats.total > 0
                      ? `${Math.round((studyStats.correct / studyStats.total) * 100)}%`
                      : '0%'}
                  </span>{' '}
                  ({studyStats.correct}/{studyStats.total})
                </div>
              </div>

              {studyMode !== 'search' && (
                <div className="py-3.5 px-4 mt-4 rounded-xl bg-[#080B12]/70 border border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">出題範囲 (No.)</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={currentBook.words.length}
                        value={studyRangeStart}
                        onChange={(e) => {
                          setStudyRangeStart(Number(e.target.value) || 1);
                          setCurrentWordIdx(0);
                          setSelectedChoice(null);
                        }}
                        className="w-16 bg-[#131929] border border-white/[0.12] rounded-lg px-2 py-1 text-[#F5F5F0]"
                      />
                      <span className="text-slate-400">〜</span>
                      <input
                        type="number"
                        min={1}
                        max={currentBook.words.length}
                        value={studyRangeEnd}
                        onChange={(e) => {
                          setStudyRangeEnd(Number(e.target.value) || currentBook.words.length);
                          setCurrentWordIdx(0);
                          setSelectedChoice(null);
                        }}
                        className="w-16 bg-[#131929] border border-white/[0.12] rounded-lg px-2 py-1 text-[#F5F5F0]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">出題数</label>
                    <select
                      value={studyQuestionLimit}
                      onChange={(e) => {
                        setStudyQuestionLimit(Number(e.target.value));
                        setCurrentWordIdx(0);
                        setSelectedChoice(null);
                      }}
                      className="w-full bg-[#131929] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-[#F5F5F0]"
                    >
                      <option value={3}>3問</option>
                      <option value={5}>5問（全範囲）</option>
                      <option value={10}>10問</option>
                      <option value={20}>20問</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">出題方向</label>
                    <select
                      value={studyDirection}
                      onChange={(e) => {
                        setStudyDirection(e.target.value);
                        setSelectedChoice(null);
                        setIsFlipped(false);
                      }}
                      className="w-full bg-[#131929] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-[#F5F5F0]"
                    >
                      <option value="en-to-ja">単語 → 意味</option>
                      <option value="ja-to-en">意味 → 単語</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">出題順</label>
                    <select
                      value={studyOrder}
                      onChange={(e) => {
                        setStudyOrder(e.target.value);
                        setStudySessionSeed((s) => s + 1);
                        setCurrentWordIdx(0);
                        setSelectedChoice(null);
                      }}
                      className="w-full bg-[#131929] border border-white/[0.12] rounded-lg px-2.5 py-1.5 text-[#F5F5F0]"
                    >
                      <option value="sequential">番号順（順番通り）</option>
                      <option value="random">ランダム出題</option>
                    </select>
                  </div>
                </div>
              )}

              {studyMode === 'search' ? (
                <div className="pt-5 space-y-4">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={wordSearchQuery}
                      onChange={(e) => setWordSearchQuery(e.target.value)}
                      placeholder={`${currentBook.title} の単語・意味を検索...`}
                      className="w-full bg-white/[0.04] border border-white/[0.09] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#F5F5F0] placeholder-slate-500 focus:outline-none focus:border-[#C5A059]/50"
                    />
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {currentBook.words
                      .filter(
                        (w) =>
                          w.word.toLowerCase().includes(wordSearchQuery.toLowerCase()) ||
                          w.meaning.includes(wordSearchQuery)
                      )
                      .map((w) => (
                        <div key={w.id} className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-sm font-medium text-[#D4AF37]">{w.word}</p>
                            <p className="text-xs text-slate-300 mt-0.5">{w.meaning}</p>
                          </div>
                          <p className="text-xs text-slate-400 hidden sm:block max-w-xs truncate">
                            {w.example}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              ) : studyMode === 'flashcard' ? (
                <div className="pt-6 max-w-lg mx-auto text-center space-y-5">
                  <div
                    onClick={() => setIsFlipped(!isFlipped)}
                    className="h-56 rounded-2xl bg-gradient-to-br from-[#141C2E] to-[#0B0F1A] border border-[#C5A059]/40 p-6 flex flex-col items-center justify-center cursor-pointer hover:border-[#D4AF37] transition shadow-xl"
                  >
                    <span className="text-[11px] uppercase tracking-widest text-[#C5A059] mb-3">
                      {isFlipped ? '意味・例文' : `${currentBook.title} • タップで裏返す`}
                    </span>
                    {!isFlipped ? (
                      <p className="text-3xl font-serif font-medium text-[#F5F5F0] tracking-wide">
                        {activeQuizData.prompt}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xl font-medium text-[#D4AF37]">{activeQuizData.answer}</p>
                        <p className="text-xs text-slate-300 italic">{activeWord.example}</p>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIsFlipped(!isFlipped)}
                      className="px-4 py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs text-slate-200 hover:bg-white/[0.1]"
                    >
                      カードをめくる
                    </button>
                    <button
                      type="button"
                      onClick={nextWord}
                      className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold hover:bg-[#e5c149]"
                    >
                      次の単語へ
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-6 max-w-xl mx-auto space-y-6">
                  <div className="text-center space-y-2">
                    <span className="text-[11px] tracking-widest text-[#C5A059]">
                      {currentBook.title} • 第 {(currentWordIdx % studyWordList.length) + 1} /{' '}
                      {studyWordList.length} 問
                    </span>
                    <h3 className="text-3xl font-serif font-medium text-[#F5F5F0] tracking-wide py-2">
                      {activeQuizData.prompt}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {activeQuizData.choices.map((choice, idx) => {
                      const isSelected = selectedChoice === choice;
                      const isCorrect = choice === activeQuizData.answer;
                      let btnStyle =
                        'bg-white/[0.03] border-white/[0.08] hover:border-[#C5A059]/40 text-[#F5F5F0]';
                      if (selectedChoice !== null) {
                        if (isCorrect) {
                          btnStyle = 'bg-emerald-950/60 border-emerald-400/60 text-emerald-200';
                        } else if (isSelected) {
                          btnStyle = 'bg-red-950/60 border-red-400/60 text-red-200';
                        } else {
                          btnStyle = 'bg-white/[0.01] border-white/[0.04] text-slate-500';
                        }
                      }

                      return (
                        <button
                          type="button"
                          key={idx}                          onClick={() => handleQuizAnswer(choice)}
                          className={`w-full p-3.5 rounded-xl border text-left text-sm transition flex items-center justify-between ${btnStyle}`}
                        >
                          <span>{choice}</span>                          {selectedChoice !== null && isCorrect && (
                            <Check className="w-4 h-4 text-emerald-400" />
                          )}
                          {selectedChoice !== null && isSelected && !isCorrect && (
                            <X className="w-4 h-4 text-red-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedChoice !== null && (
                    <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-4">
                      <p className="text-xs text-slate-300 italic">{activeWord.example}</p>
                      <button
                        type="button"
                        onClick={nextWord}
                        className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold shrink-0 hover:bg-[#e5c149]"
                      >
                        次へ進む
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-1 h-5 bg-[#D4AF37] rounded-full" />
                  <h2 className="text-base font-medium text-[#F5F5F0]">
                    学校・学年・クラス・個人予定
                  </h2>
                </div>
                <span className="text-xs text-slate-400">
                  {now.getFullYear()}年{now.getMonth() + 1}月
                </span>
              </div>

              <div className="space-y-3">
                {visibleEvents
                  .slice()
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((ev) => {
                    const scopeBadge = {
                      SCHOOL: {
                        label: '学校全体',
                        cls: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
                      },
                      GRADE: {
                        label: `${ev.grade || currentUser.grade}全体`,
                        cls: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
                      },
                      CLASS: {
                        label: `${ev.grade || currentUser.grade}${ev.className || currentUser.className}`,
                        cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
                      },
                      PERSONAL: {
                        label: '個人予定',
                        cls: 'bg-slate-700/50 text-slate-300 border-slate-600/40',
                      },
                    }[ev.scope];

                    return (
                      <div
                        key={ev.id}
                        className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono text-[#D4AF37]">{ev.date}</span>
                            <span className="text-xs text-slate-400">{ev.time}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded border ${scopeBadge.cls}`}>
                              {scopeBadge.label}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-[#F5F5F0]">{ev.title}</p>
                          <p className="text-xs text-slate-400">{ev.note}</p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>

            <section className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl h-fit">
              <h3 className="text-sm font-medium text-[#F5F5F0] mb-4 flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#D4AF37]" />
                <span>新しい予定を追加</span>
              </h3>

              <form onSubmit={handleAddEvent} className="space-y-3.5">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">日付</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full bg-white/[0.04] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">時刻</label>
                  <input
                    type="time"
                    value={newEventTime}
                    onChange={(e) => setNewEventTime(e.target.value)}
                    className="w-full bg-white/[0.04] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">予定タイトル</label>
                  <input
                    type="text"
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    placeholder="例：英単語テスト / 部活ミーティング"
                    className="w-full bg-white/[0.04] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-[#F5F5F0] placeholder-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">公開・配信範囲</label>
                  <select
                    value={isAnyAdmin ? newEventScope : 'PERSONAL'}
                    onChange={(e) => setNewEventScope(e.target.value)}
                    disabled={!isAnyAdmin}
                    className="w-full bg-[#131929] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                  >
                    <option value="PERSONAL">個人予定（自分のみ表示）</option>
                    {isAnyAdmin && (
                      <>
                        <option value="CLASS">
                          {currentUser.grade}
                          {currentUser.className} 全体に配信 (CLASS_ADMIN)
                        </option>
                        <option value="GRADE">
                          {currentUser.grade} 全体に配信 (GRADE_ADMIN)
                        </option>
                        <option value="SCHOOL">
                          {currentUser.school} 全体に配信 (SCHOOL_ADMIN)
                        </option>
                      </>
                    )}
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold hover:bg-[#e5c149] transition"
                >
                  予定を登録する
                </button>
              </form>
            </section>
          </div>
        )}

        {activeTab === 'board' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 bg-[#0D121F]/80 p-1.5 rounded-xl border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setBoardTab('school')}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition ${
                    boardTab === 'school'
                      ? 'bg-[#D4AF37] text-[#07090F] font-semibold'
                      : 'text-slate-300 hover:text-[#F5F5F0]'
                  }`}
                >
                  学校掲示板
                </button>
                <button
                  type="button"
                  onClick={() => setBoardTab('grade')}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition ${
                    boardTab === 'grade'
                      ? 'bg-[#D4AF37] text-[#07090F] font-semibold'
                      : 'text-slate-300 hover:text-[#F5F5F0]'
                  }`}
                >
                  学年掲示板（1年）
                </button>
              </div>

              {isAnyAdmin ? (
                <button
                  type="button"
                  onClick={() => setShowNewPostModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold hover:bg-[#e5c149] transition flex items-center gap-1.5 shadow-lg"
                >
                  <Plus className="w-4 h-4" />
                  <span>新規お知らせ投稿</span>
                </button>
              ) : (
                <span className="text-xs text-slate-400 bg-white/[0.03] px-3 py-2 rounded-xl border border-white/[0.06]">
                  一般生徒は閲覧専用です（Admin権限で投稿可能）
                </span>
              )}
            </div>

            <div className="space-y-4">
              {visiblePosts
                .filter((p) => p.board === boardTab)
                .map((post) => {
                  const isMyPost = post.author === `${currentUser.lastName} ${currentUser.firstName}`;
                  const canDelete = isMyPost || isAnyAdmin;

                  return (
                    <article
                      key={post.id}
                      className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {post.pinned && (
                              <span className="text-[10px] px-2 py-0.5 rounded bg-[#C5A059]/20 text-[#D4AF37] border border-[#C5A059]/40">
                                重要
                              </span>
                            )}
                            <RoleBadge role={post.authorRole} />
                            <span className="text-xs text-slate-400">{post.author}</span>
                            <span className="text-[11px] text-slate-500">• {post.date}</span>
                          </div>
                          <h3 className="text-base font-medium text-[#F5F5F0] pt-1">{post.title}</h3>
                        </div>

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(post.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-950/30 transition"
                            title="投稿を削除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {post.content}
                      </p>
                    </article>
                  );
                })}
            </div>
          </div>
        )}

        {activeTab === 'games' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#0F1523]/90 backdrop-blur-xl border border-white/[0.1] p-5 sm:p-6 shadow-xl">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-[#C5A059]/10 border border-[#D4AF37]/25 flex items-center justify-center">
                  <Gamepad2 className="w-5 h-5 text-[#D4AF37]" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-[#F5F5F0]">ゲーム</h2>
                  <p className="text-xs text-slate-400">Nova Game Library</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {GAME_CATALOG.map((game) => (
                  <article
                    key={game.id}
                    className="group rounded-2xl bg-white/[0.025] border border-white/[0.08] overflow-hidden hover:border-[#D4AF37]/35 transition"
                  >
                    <div className="relative aspect-[16/9] bg-black overflow-hidden border-b border-white/[0.06]">
                      <iframe
                        src={game.preview || game.path}
                        title={`${game.title} preview`}
                        loading="lazy"
                        tabIndex={-1}
                        className="absolute inset-0 w-full h-full border-0 pointer-events-none"
                        sandbox="allow-scripts allow-same-origin"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/10 pointer-events-none" />
                      <div className="absolute left-4 right-4 bottom-3 flex items-end justify-between gap-3 pointer-events-none">
                        <div>
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                              {game.genre}
                            </span>
                            {game.status === 'available' && (
                              <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-400/20">
                                PLAY
                              </span>
                            )}
                          </div>
                          <h3 className="text-xl font-semibold tracking-wide text-[#F5F5F0]">{game.title}</h3>
                          <p className="text-[11px] tracking-[0.22em] text-slate-300 mt-1">{game.subtitle}</p>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 space-y-3">
                      <p className="text-xs text-slate-400 leading-relaxed min-h-[2.5rem]">
                        {game.description}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>プレイ回数</span>
                        <span className="font-mono text-slate-300">
                          {Number(gamePlayCounts[game.id] || 0).toLocaleString('ja-JP')} 回
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => launchGame(game)}
                        className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold hover:bg-[#e5c149] transition"
                      >
                        {game.status === 'available' ? 'ゲームを起動' : '近日公開'}
                      </button>
                    </div>
                  </article>
                ))}

                <article className="rounded-2xl bg-white/[0.015] border border-dashed border-white/[0.08] flex items-center justify-center min-h-[260px]">
                  <div className="text-center px-6">
                    <p className="text-sm text-slate-300">新しいゲームが順次追加されます</p>
                    <p className="text-[11px] text-slate-500 mt-1">Novaのアップデートで少しずつ増えていきます</p>
                  </div>
                </article>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-medium text-[#F5F5F0]">アカウント情報</h2>
                <span className="text-[11px] text-slate-400">
                  ローカル永続化済み • 学校データ完全分離
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                  <p className="text-[11px] text-slate-400">所属学校</p>
                  <p className="text-sm font-medium text-[#F5F5F0] mt-1">{currentUser.school}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                  <p className="text-[11px] text-slate-400">学年・クラス</p>
                  <p className="text-sm font-medium text-[#F5F5F0] mt-1">
                    {currentUser.grade} {currentUser.className}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                  <p className="text-[11px] text-slate-400">出席番号</p>
                  <p className="text-sm font-medium text-[#F5F5F0] mt-1">
                    {currentUser.attendanceNumber}番
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                  <p className="text-[11px] text-slate-400">氏名</p>
                  <p className="text-sm font-medium text-[#F5F5F0] mt-1">
                    {currentUser.lastName} {currentUser.firstName}
                  </p>
                </div>
              </div>
            </section>

            {isAnyAdmin && (
              <section
                onClick={() => setShowAdminPanelModal(true)}
                className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-[#C5A059]/40 hover:border-[#D4AF37] p-5 sm:p-6 shadow-xl cursor-pointer transition flex items-center justify-between gap-4 group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#C5A059]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5 text-[#D4AF37]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-medium text-[#F5F5F0]">
                        管理者コントロールパネル
                      </h2>
                      {effectiveRoles.map((r) => (
                        <RoleBadge key={r} role={r} />
                      ))}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      生徒管理・権限変更（自分を含む）・即時BAN・パスワード再発行・選挙管理
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-[#D4AF37] group-hover:translate-x-1 transition shrink-0" />
              </section>
            )}

            <section className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl space-y-4">
              <h2 className="text-base font-medium text-[#F5F5F0]">通知・通話設定</h2>
              <div className="divide-y divide-white/[0.06]">
                {[
                  { key: 'messages', label: 'トーク・メッセージのプッシュ通知' },
                  { key: 'friendRequests', label: 'フレンド申請の通知' },
                  { key: 'announcements', label: '学校・学年掲示板の新着通知' },
                  { key: 'incomingCalls', label: '音声・ビデオ通話の着信通知' },
                ].map((item) => (
                  <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                    <span className="text-sm text-slate-200">{item.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setNotifSettings((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                      }
                      className={`w-11 h-6 rounded-full transition p-0.5 ${
                        notifSettings[item.key] ? 'bg-[#D4AF37]' : 'bg-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-[#07090F] transition-transform ${
                          notifSettings[item.key] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-[#0D121F]/80 backdrop-blur-xl border border-white/[0.08] p-5 sm:p-6 shadow-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowTermsModal(true)}
                  className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-slate-200"
                >
                  利用規約・プライバシーポリシー (v1.2 同意済)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsAuthenticated(false);
                    setAuthScreenMode('login');
                  }}
                  className="px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs text-[#F2D272]"
                >
                  ログアウト
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(true)}
                className="px-4 py-2 rounded-xl bg-red-950/30 hover:bg-red-950/50 border border-red-500/30 text-xs text-red-300"
              >
                アカウント退会・データ削除
              </button>
            </section>
          </div>
        )}
      </main>

      {/* 下部ナビゲーション */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-[#07090F]/90 backdrop-blur-2xl border-t border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-2 h-18 py-1.5 grid grid-cols-7 gap-1">
          {[
            { id: 'home', label: 'ホーム', icon: Home },
            { id: 'talk', label: 'トーク', icon: MessageSquare, badge: totalUnreadCount },
            { id: 'study', label: '学習', icon: BookOpen },
            { id: 'schedule', label: '予定', icon: Calendar },
            { id: 'board', label: '掲示板', icon: ClipboardList },
            { id: 'games', label: 'ゲーム', icon: Gamepad2 },
            { id: 'settings', label: '設定', icon: Settings },
          ].map((nav) => {
            const Icon = nav.icon;
            const isActive = activeTab === nav.id;
            return (
              <button
                type="button"
                key={nav.id}
                onClick={() => setActiveTab(nav.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                  isActive
                    ? 'text-[#D4AF37] bg-[#C5A059]/10'
                    : 'text-slate-400 hover:text-[#F5F5F0] hover:bg-white/[0.03]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {nav.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 px-1 min-w-[16px] h-4 rounded-full bg-[#D4AF37] text-[#07090F] text-[10px] font-bold flex items-center justify-center">
                      {nav.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] mt-1 font-medium tracking-wide">{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 1. 時間割プレート編集モーダル */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlate}
            className="w-full max-w-md rounded-2xl bg-[#101726] border border-[#D4AF37]/45 p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-medium text-[#D4AF37] tracking-wider">
                  プレート時間割エディタ
                </span>
                <h3 className="text-base font-semibold text-[#F5F5F0] mt-0.5">
                  {editingSlot.day}曜日 {editingSlot.period}限目のプレート設定
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="p-1.5 rounded-lg bg-white/[0.06] text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-200 mb-1">
                  教科名 <span className="text-[#D4AF37]">*</span>
                </label>
                <input
                  type="text"
                  value={plateSubjectInput}
                  onChange={(e) => setPlateSubjectInput(e.target.value)}
                  placeholder="例：数学I、現代の国語、英語コミュニケーションI"
                  className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3.5 py-2.5 text-sm text-[#F5F5F0] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">担当教員</label>
                  <input
                    type="text"
                    value={plateTeacherInput}
                    onChange={(e) => setPlateTeacherInput(e.target.value)}
                    placeholder="例：高橋 誠"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-200 mb-1">教室・場所</label>
                  <input
                    type="text"
                    value={plateRoomInput}
                    onChange={(e) => setPlateRoomInput(e.target.value)}
                    placeholder="例：1-5教室 / LL教室"
                    className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0] placeholder-slate-500 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-200 mb-2">
                  プレートカラーアクセント
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(PLATE_COLORS).map((c) => {
                    const selected = plateColorInput === c.id;
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => setPlateColorInput(c.id)}
                        className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 transition ${
                          selected
                            ? `${c.bg} ${c.border} text-[#F5F5F0] font-semibold ring-1 ring-[#D4AF37]`
                            : 'bg-[#080B12]/60 border-white/[0.08] text-slate-300 hover:border-white/[0.2]'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium text-slate-200">
                    一時的な授業変更バッジを表示する
                  </span>
                  <input
                    type="checkbox"
                    checked={hasScheduleChange}
                    onChange={(e) => setHasScheduleChange(e.target.checked)}
                    className="rounded border-slate-500 bg-slate-800 text-[#D4AF37]"
                  />
                </label>

                {hasScheduleChange && (
                  <div className="p-3 rounded-xl bg-[#080B12]/80 border border-amber-400/30 space-y-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">変更種別</label>
                      <select
                        value={changeTypeInput}
                        onChange={(e) => setChangeTypeInput(e.target.value)}
                        className="w-full bg-[#151D30] border border-white/[0.12] rounded-lg px-3 py-1.5 text-xs text-[#F5F5F0]"
                      >
                        <option value="教室変更">教室変更</option>
                        <option value="教科変更">教科変更</option>
                        <option value="時限変更">時限変更</option>
                        <option value="休講">休講</option>
                        <option value="臨時授業">臨時授業</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-300 mb-1">変更詳細メモ</label>
                      <input
                        type="text"
                        value={changeNoteInput}
                        onChange={(e) => setChangeNoteInput(e.target.value)}
                        placeholder="例：1-5教室 → LL教室 に変更"
                        className="w-full bg-[#151D30] border border-white/[0.12] rounded-lg px-3 py-1.5 text-xs text-[#F5F5F0]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
              {editingSlot.existing ? (
                <button
                  type="button"
                  onClick={handleDeletePlate}
                  className="px-3 py-2 rounded-xl bg-red-950/50 hover:bg-red-900/60 border border-red-500/35 text-xs text-red-200 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>コマ削除</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs text-slate-200 hover:bg-white/[0.1]"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#080B12] text-xs font-semibold hover:bg-[#e5c149]"
                >
                  プレートを保存
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 2. CLASS_ADMIN 選挙モーダル */}
      {showElectionModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0E1422] border border-[#C5A059]/40 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-[#D4AF37]">
                  選挙期間：7日間（残り 4日）
                </span>
                <h3 className="text-lg font-medium text-[#F5F5F0] mt-0.5">
                  {currentUser.grade}
                  {currentUser.className} CLASS_ADMIN 選出選挙
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  過半数または最多得票者が当選（同率1位は全員当選 / 本人投票不可）
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowElectionModal(false)}
                className="p-1.5 rounded-lg bg-white/[0.05] text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {electionCandidates.map((cand) => {
                const isSelf = cand.userId === currentUser.id;
                const isVoted = votedCandidateId === cand.id;
                return (
                  <div
                    key={cand.id}
                    className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400">{cand.number}番</span>
                        <span className="text-sm font-medium text-[#F5F5F0]">{cand.name}</span>
                        {isSelf && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">
                            あなた
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">{cand.manifesto}</p>
                      <p className="text-xs text-[#D4AF37] font-medium pt-0.5">
                        現在 {cand.votes} 票
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleVote(cand)}
                      disabled={isSelf || votedCandidateId !== null}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition ${
                        isVoted
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : isSelf || votedCandidateId !== null
                          ? 'bg-white/[0.04] text-slate-500 cursor-not-allowed'
                          : 'bg-[#D4AF37] text-[#07090F] hover:bg-[#e5c149]'
                      }`}
                    >
                      {isVoted ? '投票済' : isSelf ? '投票不可' : '投票する'}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setCandidateIds((prev) => {
                    const exists = prev.includes(currentUser.id);
                    const next = exists
                      ? prev.filter((id) => id !== currentUser.id)
                      : [...prev, currentUser.id];
                    showToast(
                      exists ? '立候補を取り下げました' : 'CLASS_ADMIN選挙に立候補しました'
                    );
                    return next;
                  });
                }}
                className="text-xs text-[#C5A059] hover:underline"
              >
                {isCandidate ? '立候補を取り下げる' : 'この選挙に立候補する'}
              </button>
              <button
                type="button"
                onClick={() => setShowElectionModal(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs text-slate-200"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. 着信オーバーレイ */}
      {incomingCall && (
        <div className="fixed inset-0 z-50 bg-[#05070C]/90 backdrop-blur-xl flex flex-col items-center justify-between py-16 px-6">
          <div className="text-center space-y-3 mt-8">
            <span className="px-3 py-1 rounded-full bg-[#C5A059]/20 text-[#D4AF37] text-xs tracking-wider border border-[#C5A059]/40">
              Nova {incomingCall.type} 着信中...
            </span>
            <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-[#1C263F] to-[#0D121F] border-2 border-[#D4AF37] flex items-center justify-center text-3xl font-serif text-[#F5F5F0] shadow-2xl mt-4">
              {incomingCall.caller.slice(0, 1)}
            </div>
            <h3 className="text-2xl font-light text-[#F5F5F0] pt-2">{incomingCall.caller}</h3>
            <p className="text-xs text-slate-400">
              {currentUser.school} • WebRTC 通話
            </p>
          </div>

          <div className="flex items-center gap-12 mb-8">
            <button
              type="button"
              onClick={() => {
                setIncomingCall(null);
                showToast('着信を拒否しました');
              }}
              className="flex flex-col items-center gap-2 group"
            >
              <div className="w-16 h-16 rounded-full bg-red-600 group-hover:bg-red-500 flex items-center justify-center text-white shadow-xl transition">
                <PhoneOff className="w-7 h-7" />
              </div>
              <span className="text-xs text-slate-300">拒否</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const caller = incomingCall.caller;
                setIncomingCall(null);
                setActiveCall({ type: 'audio', target: caller, status: 'connected' });
              }}
              className="flex flex-col items-center gap-2 group"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-600 group-hover:bg-emerald-500 flex items-center justify-center text-white shadow-xl transition animate-pulse">
                <Phone className="w-7 h-7" />
              </div>
              <span className="text-xs text-slate-300">応答</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. 通話中オーバーレイ */}
      {activeCall && (
        <div className="fixed bottom-22 right-4 z-50 w-72 rounded-2xl bg-[#111829]/95 backdrop-blur-xl border border-[#D4AF37]/50 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-xs font-medium text-[#F5F5F0] truncate">
                {activeCall.target}
              </span>
            </div>
            <span className="text-[10px] text-[#D4AF37]">
              {activeCall.type === 'video' ? 'ビデオ通話' : '音声通話'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 font-mono">
            通話中 • {String(Math.floor(callSeconds / 60)).padStart(2, '0')}:
            {String(callSeconds % 60).padStart(2, '0')}
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCall(null);
              showToast('通話を終了しました');
            }}
            className="w-full py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-medium flex items-center justify-center gap-1.5"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>通話を終了</span>
          </button>
        </div>
      )}

      {/* 5. 掲示板新規投稿モーダル */}
      {showNewPostModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePost}
            className="w-full max-w-lg rounded-2xl bg-[#0E1422] border border-[#C5A059]/40 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-medium text-[#F5F5F0]">
              {boardTab === 'school' ? '学校掲示板' : '学年掲示板（1年）'} に新規投稿
            </h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">タイトル</label>
              <input
                type="text"
                value={newPostTitle}
                onChange={(e) => setNewPostTitle(e.target.value)}
                placeholder="お知らせの件名を入力"
                className="w-full bg-white/[0.04] border border-white/[0.1] rounded-xl px-3.5 py-2 text-sm text-[#F5F5F0]"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">本文</label>
              <textarea
                rows={4}
                value={newPostContent}
                onChange={(e) => setNewPostContent(e.target.value)}
                placeholder="生徒へ共有する連絡事項を入力してください..."
                className="w-full bg-white/[0.04] border border-white/[0.1] rounded-xl px-3.5 py-2 text-sm text-[#F5F5F0]"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPostModal(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.05] text-xs text-slate-300"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold"
              >
                投稿する
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. 掲示板削除確認ダイアログ */}
      {confirmDeletePostId && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#0E1422] border border-red-500/40 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-medium text-[#F5F5F0]">投稿を削除しますか？</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              この操作は取り消せません。掲示板から該当のお知らせが完全に削除されます。
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePostId(null)}
                className="px-4 py-2 rounded-xl bg-white/[0.05] text-xs text-slate-300"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => handleDeletePost(confirmDeletePostId)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. 利用規約モーダル */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0E1422] border border-[#C5A059]/40 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-medium text-[#F5F5F0]">
              Nova 利用規約・プライバシーポリシー (v1.2)
            </h3>
            <div className="text-xs text-slate-300 space-y-2 max-h-60 overflow-y-auto leading-relaxed pr-1">
              <p>
                1. Novaは中学校・高校の学校生活および学習支援を目的とした学校専用プラットフォームです。
              </p>
              <p>
                2. 学校ごとにデータは完全に分離され、他校の生徒が校内情報や掲示板を閲覧することはありません。
              </p>
              <p>
                3. なりすまし登録、誹謗中傷、不適切なコンテンツの投稿は禁止されており、管理者による削除またはアカウント停止（BAN）の対象となります。
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. 退会確認モーダル */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0E1422] border border-red-500/40 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-medium text-[#F5F5F0]">アカウントの退会確認</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              退会すると個人情報・出席番号の枠は解放され、新規登録が可能になります。
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.05] text-xs text-slate-300"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  setClassmates((prev) =>
                    prev.filter((m) => !(m.id === currentUser.id && !isSuperAdminAccount(currentUser)))
                  );
                  setShowWithdrawModal(false);
                  setIsAuthenticated(false);
                  setAuthScreenMode('register');
                  showToast('退会処理を行い、出席番号枠を解放しました');
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                退会を実行する
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. 新規グループ作成モーダル */}
      {showCreateGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGroup}
            className="w-full max-w-md rounded-2xl bg-[#0E1422] border border-[#C5A059]/40 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-[#F5F5F0]">新しいグループを作成</h3>
              <button
                type="button"
                onClick={() => setShowCreateGroupModal(false)}
                className="p-1.5 rounded-lg bg-white/[0.05] text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">グループ名</label>
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="例：1-5 球技大会作戦会議"
                className="w-full bg-[#080B12] border border-white/[0.12] rounded-xl px-3.5 py-2 text-sm text-[#F5F5F0]"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">招待メンバーを選択</label>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {classmates
                  .filter(
                    (m) =>
                      m.id !== currentUser.id &&
                      m.status === 'active' &&
                      (m.school || '山村学園高校') === currentUser.school
                  )
                  .map((m) => {
                    const checked = selectedGroupMemberIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] text-xs cursor-pointer"
                      >
                        <span>
                          {m.grade || '1年'}
                          {m.className || '5組'} {m.number}番 {m.name}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedGroupMemberIds((prev) =>
                              checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            )
                          }
                          className="rounded border-slate-500 bg-slate-800 text-[#D4AF37]"
                        />
                      </label>
                    );
                  })}
                {classmates.filter(
                  (m) =>
                    m.id !== currentUser.id &&
                    m.status === 'active' &&
                    (m.school || '山村学園高校') === currentUser.school
                ).length === 0 && (
                  <p className="text-[11px] text-slate-400 py-2">
                    同じ学校の他の登録生徒が追加されるとここに表示されます
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateGroupModal(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.05] text-xs text-slate-300"
              >
                キャンセル              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#D4AF37] text-[#07090F] text-xs font-semibold"
              >                グループ作成
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 10. 管理者コントロールパネルモーダル */}
      {showAdminPanelModal && isAnyAdmin && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-[#0E1422] border border-[#C5A059]/45 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-[#D4AF37]" />
                <div>
                  <h3 className="text-base font-semibold text-[#F5F5F0]">
                    管理者コントロールパネル（{currentUser.school}）
                  </h3>
                  <p className="text-xs text-slate-400">
                    権限変更（自分を含む）・即時BAN・パスワード再発行・選挙管理
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminPanelModal(false)}
                className="p-1.5 rounded-lg bg-white/[0.06] text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>サーバー登録アカウント: {classmates.length}名</span>
              {adminUsersLoading && <span className="flex items-center gap-1.5"><RefreshCw className="w-3 h-3 animate-spin" />読み込み中…</span>}
            </div>

            {isSuperAdmin && (
              <div className="rounded-2xl border border-[#C5A059]/35 bg-[#080B12]/70 p-4">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div>
                    <p className="text-xs font-semibold text-[#F5F5F0]">サーバー保存領域</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">SUPER ADMINのみ表示</p>
                  </div>
                  {adminStorageLoading && <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37] animate-spin" />}
                </div>
                {adminStorage ? (
                  (() => {
                    const totalBytes = Number(adminStorage.storageQuotaBytes || adminStorage.totalBytes) || 0;
                    const usedBytes = Math.max(0, Number(adminStorage.databaseBytes || adminStorage.usedBytes) || 0);
                    const freeBytes = Math.max(0, totalBytes - usedBytes);
                    const usedPercent = totalBytes > 0
                      ? Math.max(0, Math.min(100, (usedBytes / totalBytes) * 100))
                      : 0;
                    const freePercent = Math.max(0, 100 - usedPercent);
                    return (
                      <div className="space-y-3">
                        <div className="rounded-xl bg-white/[0.035] border border-white/[0.06] p-3.5">
                          <div className="flex items-end justify-between gap-3">
                            <div>
                              <p className="text-[10px] text-slate-500">残りの使用可能容量</p>
                              <p className="text-xl font-bold text-[#D4AF37] mt-1">{formatBytesForDisplay(freeBytes)}</p>
                            </div>
                            <p className="text-lg font-bold text-[#F5F5F0]">{freePercent.toFixed(1)}%</p>
                          </div>
                          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-white/[0.08] border border-white/[0.08]" aria-label={'使用量 ' + usedPercent.toFixed(1) + '%'}>
                            <div className="h-full rounded-full bg-[#D4AF37] transition-all duration-500" style={{ width: usedPercent + '%' }} />
                          </div>
                          <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-500">
                            <span>使用中 {formatBytesForDisplay(usedBytes)}（{usedPercent.toFixed(1)}%）</span>
                            <span>利用可能 {formatBytesForDisplay(totalBytes)}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          <div className="rounded-xl bg-white/[0.035] border border-white/[0.06] p-3">
                            <p className="text-[10px] text-slate-500">現在の使用量</p>
                            <p className="text-sm font-semibold text-[#F5F5F0] mt-1">{formatBytesForDisplay(usedBytes)}</p>
                          </div>
                          <div className="rounded-xl bg-white/[0.035] border border-white/[0.06] p-3">
                            <p className="text-[10px] text-slate-500">実際に利用可能</p>
                            <p className="text-sm font-semibold text-[#F5F5F0] mt-1">{formatBytesForDisplay(totalBytes)}</p>
                          </div>
                          <div className="rounded-xl bg-white/[0.035] border border-white/[0.06] p-3">
                            <p className="text-[10px] text-slate-500">残り容量</p>
                            <p className="text-sm font-semibold text-[#F5F5F0] mt-1">{formatBytesForDisplay(freeBytes)}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-xs text-slate-400">{adminStorageError || '保存領域の情報を取得できませんでした。'}</p>
                )}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-slate-400">
                    <th className="py-2.5 px-3">番号</th>
                    <th className="py-2.5 px-3">氏名</th>
                    <th className="py-2.5 px-3">現在の権限 / 状態</th>
                    <th className="py-2.5 px-3">権限変更（自分を含む）</th>
                    <th className="py-2.5 px-3 text-right">管理操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {classmates.map((member) => {
                    const isTargetSuper = member.roles.includes('SUPER_ADMIN');
                    const isBanned = member.status === 'banned';
                    return (
                      <tr key={member.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-3 font-mono text-slate-300">{member.number}番</td>
                        <td className="py-3 px-3 font-medium text-[#F5F5F0]">
                          {member.name}
                          {member.id === currentUser.id && (
                            <span className="ml-1.5 text-[10px] text-[#D4AF37]">(自分)</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {isBanned ? (
                            <span className="px-2 py-0.5 text-[10px] rounded bg-red-950 text-red-300 border border-red-500/40">
                              BAN済（{member.banReason}）
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {member.roles.length > 0 ? (
                                member.roles.map((r) => <RoleBadge key={r} role={r} />)
                              ) : (
                                <RoleBadge role="STUDENT" />
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {!isBanned && (
                            <div className="flex flex-wrap gap-1">
                              {['CLASS_ADMIN', 'GRADE_ADMIN', 'SCHOOL_ADMIN'].map((roleKey) => {
                                const active = member.roles.includes(roleKey);
                                return (
                                  <button
                                    type="button"
                                    key={roleKey}
                                    onClick={() => handleToggleMemberRole(member.id, roleKey)}
                                    className={`px-2 py-0.5 rounded text-[10px] border transition ${
                                      active
                                        ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#F5E6B8]'
                                        : 'bg-white/[0.03] border-white/[0.1] text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    {roleKey.replace('_ADMIN', '')}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                          {!isBanned && (
                            <button
                              type="button"
                              onClick={() => {
                                const tempPw = `Nova${member.number}Reset!`;
                                setClassmates((prev) =>
                                  prev.map((m) =>
                                    m.id === member.id ? { ...m, password: tempPw } : m
                                  )
                                );
                                showToast(
                                  `${member.name}さんの仮パスワード（${tempPw}）を再発行しました`
                                );
                              }}
                              className="px-2.5 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08]"
                            >
                              PW再発行
                            </button>
                          )}
                          {isSuperAdmin && !isTargetSuper && !isBanned && (
                            <button
                              type="button"
                              onClick={() => setBanTargetMember(member)}
                              className="px-2.5 py-1 rounded bg-red-950/60 hover:bg-red-900 text-red-200 border border-red-500/40"
                            >
                              即時BAN
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() =>
                      showToast('新年度更新（進級・3年卒業処理・旧トークアーカイブ）を実行準備します')
                    }
                    className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-xs text-slate-200 flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>年度替わり・進級一括処理</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminPanelModal(false);
                    setShowElectionModal(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-xs text-slate-200 flex items-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    Admin選挙を開く（現在CLASS_ADMIN: {classAdminCount}名 /{' '}
                    {classAdminCount === 0 ? '選挙開催可能' : '選出済のため選挙不要'}）
                  </span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminPanelModal(false)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs text-slate-200"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 11. 即時BAN理由入力モーダル */}
      {banTargetMember && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleExecuteBan}
            className="w-full max-w-sm rounded-2xl bg-[#101624] border border-red-500/45 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-red-200">
              {banTargetMember.name} を即時BANする
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              BANを実行すると対象ユーザーは即座に切断・ログイン不可となり、すべてのAdmin権限も剥奪されます。
            </p>
            <div>
              <label className="block text-xs text-slate-300 mb-1">BAN理由（ログ保存）</label>
              <input
                type="text"
                value={banReasonInput}
                onChange={(e) => setBanReasonInput(e.target.value)}
                placeholder="例：なりすまし登録 / 規約違反"
                className="w-full bg-[#080B12] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-[#F5F5F0]"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanTargetMember(null)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] text-xs text-slate-300"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                即時BANを実行
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import { createRoot } from 'react-dom/client';

class NovaErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('NOVA_REACT_RENDER_ERROR', error, info);
  }
  render() {
    if (!this.state.error) return this.props.children;
    const message = this.state.error?.stack || this.state.error?.message || String(this.state.error);
    return React.createElement(
      'div',
      {
        style: {
          minHeight: '100vh',
          boxSizing: 'border-box',
          padding: '32px',
          background: '#080B12',
          color: '#F5F1E8',
          fontFamily: 'system-ui, sans-serif',
          display: 'grid',
          placeItems: 'center',
        },
      },
      React.createElement(
        'div',
        { style: { width: 'min(760px, 100%)', background: '#111722', border: '1px solid rgba(255,255,255,.14)', borderRadius: '18px', padding: '28px' } },
        React.createElement('div', { style: { fontSize: '12px', letterSpacing: '.16em', opacity: .6 } }, 'NOVA / RENDER ERROR'),
        React.createElement('h2', { style: { margin: '10px 0' } }, 'ログイン後の画面でエラーが発生しました'),
        React.createElement('p', { style: { opacity: .75 } }, 'ログイン処理は完了しています。エラー内容を表示しています。'),
        React.createElement('button', {
          type: 'button',
          onClick: () => window.location.reload(),
          style: { marginTop: '14px', padding: '11px 16px', border: 0, borderRadius: '10px', background: '#D4AF37', color: '#080B12', fontWeight: 700, cursor: 'pointer' },
        }, '再読み込み'),
        React.createElement('pre', { style: { whiteSpace: 'pre-wrap', overflow: 'auto', marginTop: '18px', padding: '14px', background: '#080B12', borderRadius: '10px', color: '#ddd', fontSize: '12px', lineHeight: 1.5 } }, message),
      ),
    );
  }
}

const root = document.getElementById('app');
if (!root) throw new Error('Nova mount point #app was not found');
createRoot(root).render(
  React.createElement(
    NovaErrorBoundary,
    null,
    React.createElement(App),
  ),
);