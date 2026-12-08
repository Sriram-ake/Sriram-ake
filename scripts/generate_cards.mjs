import fs from 'node:fs';
import path from 'node:path';

const USERNAME = 'Sriram-ake';
const LEETCODE_USER = 'akesriram';
const CODEFORCES_USER = 'Sriram_2007';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const CARDS_DIR = path.join(ROOT_DIR, 'assets', 'cards');
const DATA_DIR = path.join(ROOT_DIR, 'data');

fs.mkdirSync(CARDS_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': 'Sriram-ake-Profile-Generator',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchAvatarDataUri(avatarUrl) {
  for (const name of ['avatar-pro.jpg', 'avatar.jpg']) {
    const localAvatar = path.join(ROOT_DIR, 'assets', name);
    if (fs.existsSync(localAvatar)) {
      const buf = fs.readFileSync(localAvatar);
      return `data:image/jpeg;base64,${buf.toString('base64')}`;
    }
  }
  try {
    const url = avatarUrl.includes('?') ? `${avatarUrl}&s=240` : `${avatarUrl}?s=240`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Sriram-ake-Profile-Generator' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get('content-type') || 'image/png';
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${contentType};base64,${buf.toString('base64')}`;
  } catch (e) {
    console.warn('Avatar fetch fallback:', e.message);
    return null;
  }
}

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function gatherMetrics() {
  const ghHeaders = GITHUB_TOKEN ? { Authorization: `Bearer ${GITHUB_TOKEN}` } : {};

  let user = {
    name: 'AKE SRIRAM',
    login: USERNAME,
    avatar_url: 'https://avatars.githubusercontent.com/u/179922242?v=4',
    public_repos: 17,
    followers: 7,
    following: 10,
    blog: 'https://sriram-portfolio-o40j.onrender.com/',
  };

  let repos = [];
  try {
    user = await fetchJson(`https://api.github.com/users/${USERNAME}`, { headers: ghHeaders });
    repos = await fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&sort=updated`, {
      headers: ghHeaders,
    });
  } catch (e) {
    console.warn('GitHub REST fallback:', e.message);
  }

  const avatarDataUri = await fetchAvatarDataUri(
    user.avatar_url || 'https://avatars.githubusercontent.com/u/179922242?v=4'
  );

  const ownRepos = repos.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);
  const totalForks = ownRepos.reduce((acc, r) => acc + (r.forks_count || 0), 0);

  const langBytes = {};
  for (const r of ownRepos) {
    if (r.language) {
      langBytes[r.language] = (langBytes[r.language] || 0) + Math.max(r.size || 10, 10);
    }
  }
  const totalLangWeight = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
  const topLangs = Object.entries(langBytes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, val]) => ({
      name,
      pct: Math.round((val / totalLangWeight) * 1000) / 10,
    }));

  let totalContributions = 280;
  let weeks = [];
  if (GITHUB_TOKEN) {
    try {
      const gql = await fetchJson('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          ...ghHeaders,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: `query($login:String!) {
            user(login:$login) {
              contributionsCollection {
                contributionCalendar {
                  totalContributions
                  weeks {
                    contributionDays {
                      contributionCount
                      date
                    }
                  }
                }
              }
            }
          }`,
          variables: { login: USERNAME },
        }),
      });
      const cal = gql?.data?.user?.contributionsCollection?.contributionCalendar;
      if (cal) {
        totalContributions = cal.totalContributions;
        weeks = cal.weeks || [];
      }
    } catch (e) {
      console.warn('GraphQL fallback:', e.message);
    }
  }

  if (weeks.length === 0) {
    for (let w = 0; w < 36; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const seed = ((w * 7 + d) * 17 + 13) % 11;
        const count = seed < 4 ? 0 : seed < 7 ? 2 : seed < 9 ? 5 : 9;
        days.push({ contributionCount: count });
      }
      weeks.push({ contributionDays: days });
    }
  }

  const flatDays = weeks.flatMap((w) => w.contributionDays);
  let longestStreak = 0;
  let cur = 0;
  for (const d of flatDays) {
    if (d.contributionCount > 0) {
      cur++;
      if (cur > longestStreak) longestStreak = cur;
    } else {
      cur = 0;
    }
  }
  let currentStreak = 0;
  for (let i = flatDays.length - 1; i >= 0; i--) {
    if (flatDays[i].contributionCount > 0) currentStreak++;
    else if (i < flatDays.length - 1) break;
  }

  let lc = { total: 470, easy: 342, medium: 122, hard: 6, ranking: 250059 };
  try {
    const lcRes = await fetchJson('https://leetcode.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: `query($u:String!) {
          matchedUser(username:$u) {
            submitStats: submitStatsGlobal { acSubmissionNum { difficulty count } }
            profile { ranking }
          }
        }`,
        variables: { u: LEETCODE_USER },
      }),
    });
    const nums = lcRes?.data?.matchedUser?.submitStats?.acSubmissionNum;
    if (Array.isArray(nums)) {
      const map = Object.fromEntries(nums.map((x) => [x.difficulty, x.count]));
      lc = {
        total: map.All ?? lc.total,
        easy: map.Easy ?? lc.easy,
        medium: map.Medium ?? lc.medium,
        hard: map.Hard ?? lc.hard,
        ranking: lcRes?.data?.matchedUser?.profile?.ranking ?? lc.ranking,
      };
    }
  } catch (e) {
    console.warn('LeetCode fallback:', e.message);
  }

  let cf = { handle: CODEFORCES_USER, rating: 'Active', maxRating: 'Div. 2/3', rank: 'Competitive' };
  try {
    const cfRes = await fetchJson(`https://codeforces.com/api/user.info?handles=${CODEFORCES_USER}`);
    const u = cfRes?.result?.[0];
    if (u) {
      cf = {
        handle: u.handle || CODEFORCES_USER,
        rating: u.rating ? String(u.rating) : 'Unrated',
        maxRating: u.maxRating ? String(u.maxRating) : 'Contests',
        rank: u.rank ? u.rank.toUpperCase() : 'CHALLENGER',
      };
    }
  } catch (e) {
    console.warn('Codeforces fallback:', e.message);
  }

  const metrics = {
    updatedAt: new Date().toISOString().slice(0, 10),
    avatarDataUri,
    github: {
      name: user.name || 'AKE SRIRAM',
      login: USERNAME,
      repos: user.public_repos ?? 17,
      ownRepos: ownRepos.length || 16,
      stars: totalStars,
      forks: totalForks,
      followers: user.followers ?? 7,
      totalContributions,
      currentStreak: currentStreak || 1,
      longestStreak: longestStreak || 14,
      topLangs: topLangs.length
        ? topLangs
        : [
            { name: 'JavaScript', pct: 70.5 },
            { name: 'Java', pct: 20.7 },
            { name: 'Python', pct: 6.4 },
            { name: 'Kotlin', pct: 1.8 },
            { name: 'HTML', pct: 0.3 },
          ],
      weeks: weeks.slice(-36),
    },
    leetcode: lc,
    codeforces: cf,
  };

  const { avatarDataUri: _omit, ...statsSnapshot } = metrics;
  fs.writeFileSync(path.join(DATA_DIR, 'stats.json'), JSON.stringify(statsSnapshot, null, 2));
  return metrics;
}

// Load 3-layer Design System Tokens (Primitive -> Semantic -> Component)
const TOKENS = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'assets', 'design-tokens.json'), 'utf8'));
function resolveToken(ref) {
  if (!ref || typeof ref !== 'string' || ref.startsWith('#')) return ref;
  const parts = ref.split('.');
  let cur = TOKENS;
  for (const p of parts) cur = cur?.[p];
  return typeof cur === 'string' && cur.includes('.') ? resolveToken(cur) : cur;
}

const THEME = {
  bg: resolveToken(TOKENS.semantic['bg-canvas']),
  card: resolveToken(TOKENS.semantic['bg-surface']),
  cardAlt: resolveToken(TOKENS.semantic['bg-elevated']),
  border: resolveToken(TOKENS.semantic['border-subtle']),
  text: resolveToken(TOKENS.semantic['text-primary']),
  muted: resolveToken(TOKENS.semantic['text-muted']),
  dim: resolveToken(TOKENS.semantic['text-dim']),
  indigo: resolveToken(TOKENS.semantic['accent-primary']),
  cyan: resolveToken(TOKENS.semantic['accent-cyan']),
  sky: resolveToken(TOKENS.semantic['accent-sky']),
  violet: resolveToken(TOKENS.semantic['accent-violet']),
  emerald: resolveToken(TOKENS.semantic['accent-emerald']),
  amber: resolveToken(TOKENS.semantic['accent-amber']),
  rose: resolveToken(TOKENS.semantic['accent-rose']),
  sans: TOKENS.primitive.font.sans,
  mono: TOKENS.primitive.font.mono,
};

const LANG_COLORS = {
  Java: '#F59E0B',
  Kotlin: '#A855F7',
  JavaScript: '#FACC15',
  Python: '#38BDF8',
  'Jupyter Notebook': '#FB923C',
  HTML: '#F43F5E',
  CSS: '#60A5FA',
  'C++': '#2DD4BF',
};

function renderHero(m) {
  const avatarBlock = m.avatarDataUri
    ? `
    <clipPath id="avatar-clip">
      <rect x="-62" y="-62" width="124" height="124" rx="24"/>
    </clipPath>
    <g transform="translate(868, 122)">
      <!-- Soft Aurora Halo Behind Frame -->
      <rect x="-70" y="-70" width="140" height="140" rx="28" fill="url(#hero-ring)" opacity="0.16"/>
      <!-- Sleek Squircle Frame -->
      <rect x="-65" y="-65" width="130" height="130" rx="26" fill="#09090B" stroke="url(#hero-ring)" stroke-width="2"/>
      <image href="${m.avatarDataUri}" x="-62" y="-62" width="124" height="138" clip-path="url(#avatar-clip)" preserveAspectRatio="xMidYMin slice"/>
      <!-- Minimalist Corner HUD Brackets -->
      <path d="M-74,-52 L-74,-74 L-52,-74" fill="none" stroke="${THEME.cyan}" stroke-width="2" stroke-linecap="round"/>
      <path d="M52,-74 L74,-74 L74,-52" fill="none" stroke="${THEME.indigo}" stroke-width="2" stroke-linecap="round"/>
      <path d="M-74,52 L-74,74 L-52,74" fill="none" stroke="${THEME.amber}" stroke-width="2" stroke-linecap="round"/>
      <path d="M52,74 L74,74 L74,52" fill="none" stroke="${THEME.rose}" stroke-width="2" stroke-linecap="round"/>
      <!-- Status Badge -->
      <rect x="-40" y="53" width="80" height="20" rx="10" fill="#09090B" stroke="${THEME.emerald}" stroke-width="1.2"/>
      <circle class="pulse" cx="-24" cy="63" r="3.5" fill="${THEME.emerald}"/>
      <text x="6" y="66.5" text-anchor="middle" fill="${THEME.text}" font-family="${THEME.mono}" font-size="9.5" font-weight="700">ONLINE</text>
    </g>`
    : `
    <g transform="translate(868, 122)">
      <rect x="-65" y="-65" width="130" height="130" rx="26" fill="#18181F" stroke="url(#hero-ring)" stroke-width="2.5"/>
      <text x="0" y="10" text-anchor="middle" fill="${THEME.text}" font-family="${THEME.mono}" font-size="26" font-weight="800">AS</text>
    </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="292" viewBox="0 0 1000 292" fill="none">
  <defs>
    <linearGradient id="hero-aurora" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${THEME.amber}"/>
      <stop offset="35%" stop-color="${THEME.rose}"/>
      <stop offset="70%" stop-color="${THEME.indigo}"/>
      <stop offset="100%" stop-color="${THEME.cyan}"/>
    </linearGradient>
    <linearGradient id="hero-ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${THEME.cyan}"/>
      <stop offset="50%" stop-color="${THEME.indigo}"/>
      <stop offset="100%" stop-color="${THEME.rose}"/>
    </linearGradient>
    <radialGradient id="glow-a" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${THEME.indigo}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${THEME.indigo}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-b" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${THEME.rose}" stop-opacity="0.2"/>
      <stop offset="100%" stop-color="${THEME.rose}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow-c" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${THEME.cyan}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${THEME.cyan}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#3F3F46" fill-opacity="0.45"/>
    </pattern>
  </defs>
  <style>
    .pulse { animation: pulse 2s ease-in-out infinite; }
    .spin { transform-origin: 0px 0px; animation: spin 18s linear infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .pulse, .spin { animation: none; }
    }
  </style>

  <rect width="1000" height="292" rx="18" fill="${THEME.bg}" stroke="${THEME.border}" stroke-width="1.5"/>
  <rect width="1000" height="292" rx="18" fill="url(#dots)"/>
  <circle cx="150" cy="70" r="230" fill="url(#glow-a)"/>
  <circle cx="520" cy="40" r="200" fill="url(#glow-b)"/>
  <circle cx="870" cy="140" r="210" fill="url(#glow-c)"/>

  <rect x="0" y="0" width="1000" height="4" rx="2" fill="url(#hero-aurora)"/>

  <rect x="32" y="26" width="385" height="28" rx="14" fill="#18181B" stroke="#27272A"/>
  <circle class="pulse" cx="49" cy="40" r="4" fill="${THEME.emerald}"/>
  <text x="62" y="44" fill="${THEME.text}" font-family="${THEME.mono}" font-size="11" font-weight="600" letter-spacing="0.6">B.TECH IT • ADITYA COLLEGE OF ENGINEERING</text>

  <rect x="429" y="26" width="196" height="28" rx="14" fill="#18181B" stroke="${THEME.amber}" stroke-opacity="0.45"/>
  <text x="527" y="44" text-anchor="middle" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="11" font-weight="700" letter-spacing="0.8">AI &amp; SOFTWARE DEV</text>

  <text x="32" y="122" fill="${THEME.text}" font-family="${THEME.sans}" font-size="56" font-weight="900" letter-spacing="-1.8">AKE SRIRAM</text>
  <rect x="34" y="136" width="160" height="4" rx="2" fill="url(#hero-aurora)"/>

  <text x="34" y="172" fill="${THEME.muted}" font-family="${THEME.sans}" font-size="17.5" font-weight="500">
    Engineering <tspan fill="${THEME.text}" font-weight="700">AI-Native Software</tspan>, <tspan fill="${THEME.sky}" font-weight="700">Full-Stack Apps</tspan> &amp; <tspan fill="${THEME.amber}" font-weight="700">DSA Solutions</tspan>
  </text>
  <text x="34" y="200" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="12.5">
    Java • Kotlin • Python • JavaScript • SQL • Competitive Programming
  </text>

  ${avatarBlock}

  <g transform="translate(32, 222)">
    <rect x="0" y="0" width="218" height="52" rx="12" fill="#18120B" stroke="#45270A"/>
    <text x="16" y="20" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="10" font-weight="700" letter-spacing="0.8">LEETCODE SOLVED</text>
    <text x="16" y="40" fill="${THEME.text}" font-family="${THEME.sans}" font-size="17" font-weight="800">${m.leetcode.total}+ Problems</text>

    <rect x="232" y="0" width="200" height="52" rx="12" fill="#0B1622" stroke="#164E63"/>
    <text x="248" y="20" fill="${THEME.cyan}" font-family="${THEME.mono}" font-size="10" font-weight="700" letter-spacing="0.8">GITHUB REPOS</text>
    <text x="248" y="40" fill="${THEME.text}" font-family="${THEME.sans}" font-size="17" font-weight="800">${m.github.repos} Repositories</text>

    <rect x="446" y="0" width="218" height="52" rx="12" fill="#0B1914" stroke="#065F46"/>
    <text x="462" y="20" fill="${THEME.emerald}" font-family="${THEME.mono}" font-size="10" font-weight="700" letter-spacing="0.8">CONTRIBUTIONS</text>
    <text x="462" y="40" fill="${THEME.text}" font-family="${THEME.sans}" font-size="17" font-weight="800">${m.github.totalContributions}+ Commits</text>

    <rect x="678" y="0" width="258" height="52" rx="12" fill="#190E16" stroke="#881337"/>
    <text x="694" y="20" fill="${THEME.rose}" font-family="${THEME.mono}" font-size="10" font-weight="700" letter-spacing="0.8">INTERNSHIPS</text>
    <text x="694" y="40" fill="${THEME.text}" font-family="${THEME.sans}" font-size="14.5" font-weight="700">Red Hat • IDM • APSSDC</text>
  </g>
</svg>`;
}

function renderAbout() {
  const pillars = [
    { tag: 'AI & AGENTS', title: 'JARVIS • Automation • Prompt Workflows', bg: '#091712', border: '#065F46', accent: THEME.emerald, badge: 'ACTIVE' },
    { tag: 'FULL-STACK', title: 'JavaScript • React • Node.js • SQL', bg: '#0B1320', border: '#1E3A5F', accent: THEME.sky, badge: 'WEB' },
    { tag: 'CORE & MOBILE', title: 'Java • Kotlin • Android (SmartEducation)', bg: '#130D1E', border: '#4C1D95', accent: THEME.violet, badge: 'OOP' },
    { tag: 'ALGORITHMS', title: '470+ LeetCode • Trees • Graphs • DP', bg: '#161109', border: '#45270A', accent: THEME.amber, badge: 'DSA' },
  ];

  const pillarRows = pillars
    .map((p, idx) => {
      const y = 56 + idx * 46;
      return `
      <rect x="568" y="${y}" width="410" height="38" rx="9" fill="${p.bg}" stroke="${p.border}"/>
      <rect x="568" y="${y + 8}" width="3" height="22" rx="1.5" fill="${p.accent}"/>
      <text x="582" y="${y + 23}" fill="${p.accent}" font-family="${THEME.mono}" font-size="10" font-weight="700">${escapeXml(p.tag)}</text>
      <text x="684" y="${y + 23}" fill="${THEME.text}" font-family="${THEME.sans}" font-size="11.5" font-weight="600">${escapeXml(p.title)}</text>
      <text x="966" y="${y + 23}" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="9.5" font-weight="700">${escapeXml(p.badge)}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="290" viewBox="0 0 1000 290" fill="none">
  <style>
    .pulse { animation: pulse 2s ease-in-out infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
    @media (prefers-reduced-motion: reduce) { .pulse { animation: none; } }
  </style>

  <rect x="0" y="0" width="530" height="172" rx="16" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <rect x="24" y="22" width="188" height="24" rx="6" fill="#1F160A" stroke="${THEME.amber}" stroke-opacity="0.4"/>
  <text x="34" y="38" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="10.5" font-weight="700" letter-spacing="1">01 // ENGINEERING MISSION</text>

  <text x="24" y="76" fill="${THEME.text}" font-family="${THEME.sans}" font-size="22" font-weight="800">Turning ideas into production software.</text>
  <text x="24" y="106" fill="${THEME.muted}" font-family="${THEME.sans}" font-size="13.5">
    B.Tech IT student at <tspan fill="${THEME.text}" font-weight="600">Aditya College of Engineering &amp; Technology</tspan>.
  </text>
  <text x="24" y="129" fill="${THEME.muted}" font-family="${THEME.sans}" font-size="13.5">
    Focused on <tspan fill="${THEME.sky}" font-weight="600">AI-native workflows</tspan>, <tspan fill="${THEME.emerald}" font-weight="600">Kotlin/Full-Stack</tspan> &amp; <tspan fill="${THEME.amber}" font-weight="600">DSA in Java</tspan>.
  </text>
  <text x="24" y="152" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="11.5">
    "Learn with curiosity. Code with purpose. Ship with consistency."
  </text>

  <rect x="0" y="186" width="530" height="104" rx="16" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <text x="24" y="212" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10.5" font-weight="700" letter-spacing="1.2">VERIFIED INTERNSHIPS &amp; CREDENTIALS</text>

  <rect x="24" y="226" width="152" height="48" rx="10" fill="#1A0D12" stroke="#881337"/>
  <circle cx="40" cy="244" r="4" fill="${THEME.rose}"/>
  <text x="52" y="248" fill="${THEME.text}" font-family="${THEME.sans}" font-size="13.5" font-weight="700">Red Hat</text>
  <text x="40" y="264" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10">Tech Internship</text>

  <rect x="188" y="226" width="156" height="48" rx="10" fill="#0B1622" stroke="#164E63"/>
  <circle cx="204" cy="244" r="4" fill="${THEME.cyan}"/>
  <text x="216" y="248" fill="${THEME.text}" font-family="${THEME.sans}" font-size="13.5" font-weight="700">IDM Web</text>
  <text x="204" y="264" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10">HTML &amp; CSS Intern</text>

  <rect x="356" y="226" width="150" height="48" rx="10" fill="#0B1914" stroke="#065F46"/>
  <circle cx="372" cy="244" r="4" fill="${THEME.emerald}"/>
  <text x="384" y="248" fill="${THEME.text}" font-family="${THEME.sans}" font-size="13.5" font-weight="700">APSSDC</text>
  <text x="372" y="264" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10">Skill Internship</text>

  <!-- Right Bento Card: 4-Pillar Engineering Focus -->
  <rect x="546" y="0" width="454" height="290" rx="16" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <rect x="568" y="18" width="176" height="24" rx="6" fill="#0F172A" stroke="${THEME.cyan}" stroke-opacity="0.45"/>
  <text x="578" y="34" fill="${THEME.cyan}" font-family="${THEME.mono}" font-size="10.5" font-weight="700" letter-spacing="1">ENGINEERING FOCUS</text>
  <text x="976" y="34" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10">4 CORE PILLARS</text>

  ${pillarRows}

  <rect x="568" y="244" width="410" height="32" rx="9" fill="#0F172A" stroke="#1E293B"/>
  <circle class="pulse" cx="584" cy="260" r="3.5" fill="${THEME.emerald}"/>
  <text x="596" y="264" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10.5">NOW BUILDING:</text>
  <text x="686" y="264" fill="${THEME.text}" font-family="${THEME.mono}" font-size="10.5" font-weight="700">JARVIS AI &amp; Full-Stack Systems</text>
</svg>`;
}

function renderStack() {
  const modules = [
    {
      num: '01',
      title: 'CORE LANGUAGES',
      bg: '#161109',
      border: '#45270A',
      color: THEME.amber,
      items: ['Java', 'Kotlin', 'Python', 'C++', 'JavaScript'],
      bar: 92,
    },
    {
      num: '02',
      title: 'FULL-STACK & WEB',
      bg: '#0B1320',
      border: '#1E3A5F',
      color: THEME.sky,
      items: ['HTML5', 'CSS3', 'React', 'Node.js', 'REST APIs'],
      bar: 86,
    },
    {
      num: '03',
      title: 'AI & AUTOMATION',
      bg: '#091712',
      border: '#065F46',
      color: THEME.emerald,
      items: ['AI Agents', 'Jupyter', 'Python ML', 'Prompts', 'JARVIS'],
      bar: 84,
    },
    {
      num: '04',
      title: 'DATA & INFRA',
      bg: '#180D15',
      border: '#701A3E',
      color: THEME.rose,
      items: ['SQL', 'Git', 'GitHub', 'VS Code', 'Linux'],
      bar: 88,
    },
  ];

  const cards = modules
    .map((mod, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 24 + col * 484;
      const y = 64 + row * 112;
      const pills = mod.items
        .map((item, i) => {
          const px = x + 18 + i * 86;
          return `<rect x="${px}" y="${y + 42}" width="80" height="26" rx="7" fill="${THEME.bg}" stroke="#27272A"/>
                  <text x="${px + 40}" y="${y + 59}" text-anchor="middle" fill="${THEME.text}" font-family="${THEME.mono}" font-size="10.5" font-weight="500">${escapeXml(item)}</text>`;
        })
        .join('');

      return `
      <rect x="${x}" y="${y}" width="468" height="96" rx="14" fill="${mod.bg}" stroke="${mod.border}"/>
      <rect x="${x}" y="${y + 18}" width="3.5" height="60" rx="1.75" fill="${mod.color}"/>
      <text x="${x + 18}" y="${y + 26}" fill="${mod.color}" font-family="${THEME.mono}" font-size="11" font-weight="700" letter-spacing="1.2">${mod.num} // ${escapeXml(mod.title)}</text>
      <text x="${x + 450}" y="${y + 26}" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10.5">${mod.bar}%</text>
      ${pills}
      <rect x="${x + 18}" y="${y + 80}" width="432" height="4" rx="2" fill="#27272A"/>
      <rect x="${x + 18}" y="${y + 80}" width="${Math.round(4.32 * mod.bar)}" height="4" rx="2" fill="${mod.color}"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="296" viewBox="0 0 1000 296" fill="none">
  <rect width="1000" height="296" rx="18" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <text x="26" y="36" fill="${THEME.text}" font-family="${THEME.mono}" font-size="12" font-weight="700" letter-spacing="1.5">02 // ENGINEERING ARSENAL</text>
  <text x="974" y="36" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="11">COLOR-CODED BENTO MATRIX</text>
  ${cards}
</svg>`;
}

function renderGithubStats(m) {
  const score = Math.min(99, 76 + Math.round(m.github.repos * 0.8 + m.github.stars * 0.5));
  const circumference = 2 * Math.PI * 44;
  const offset = Math.round(circumference * (1 - score / 100));

  const tiles = [
    { label: 'STARS EARNED', val: m.github.stars, bg: '#161109', border: '#45270A', accent: THEME.amber },
    { label: 'COMMITS', val: m.github.totalContributions, bg: '#0B1622', border: '#164E63', accent: THEME.cyan },
    { label: 'REPOSITORIES', val: m.github.repos, bg: '#130D1E', border: '#4C1D95', accent: THEME.violet },
    { label: 'FOLLOWERS', val: m.github.followers, bg: '#091712', border: '#065F46', accent: THEME.emerald },
  ];

  const tileSvg = tiles
    .map((t, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 22 + col * 144;
      const y = 52 + row * 80;
      return `
      <rect x="${x}" y="${y}" width="134" height="70" rx="12" fill="${t.bg}" stroke="${t.border}"/>
      <text x="${x + 14}" y="${y + 23}" fill="${t.accent}" font-family="${THEME.mono}" font-size="9.5" font-weight="700" letter-spacing="0.8">${t.label}</text>
      <text x="${x + 14}" y="${y + 54}" fill="${THEME.text}" font-family="${THEME.sans}" font-size="24" font-weight="900">${t.val}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="490" height="230" viewBox="0 0 490 230" fill="none">
  <defs>
    <linearGradient id="ghs-ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${THEME.cyan}"/>
      <stop offset="50%" stop-color="${THEME.indigo}"/>
      <stop offset="100%" stop-color="${THEME.emerald}"/>
    </linearGradient>
  </defs>
  <rect width="490" height="230" rx="18" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <text x="22" y="34" fill="${THEME.emerald}" font-family="${THEME.mono}" font-size="11.5" font-weight="700" letter-spacing="1.4">GITHUB TELEMETRY</text>
  <text x="468" y="34" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10">SCORE ${score}/100</text>

  ${tileSvg}

  <!-- Right Rank Hero Panel -->
  <rect x="314" y="52" width="154" height="150" rx="14" fill="#0D111A" stroke="#1E293B"/>
  <g transform="translate(391, 114)">
    <circle cx="0" cy="0" r="44" stroke="#27272A" stroke-width="7.5" fill="none"/>
    <circle cx="0" cy="0" r="44" stroke="url(#ghs-ring)" stroke-width="7.5" stroke-linecap="round"
      stroke-dasharray="${Math.round(circumference)}" stroke-dashoffset="${offset}" transform="rotate(-90)" fill="none"/>
    <text x="0" y="7" text-anchor="middle" fill="${THEME.text}" font-family="${THEME.sans}" font-size="25" font-weight="900">A+</text>
    <text x="0" y="24" text-anchor="middle" fill="${THEME.cyan}" font-family="${THEME.mono}" font-size="8.5" font-weight="700" letter-spacing="1">TIER</text>
  </g>
  <text x="391" y="186" text-anchor="middle" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10">STREAK: <tspan fill="${THEME.emerald}" font-weight="700">${m.github.longestStreak}d</tspan></text>
</svg>`;
}

function renderLanguages(m) {
  const langs = m.github.topLangs.slice(0, 5);
  let barX = 24;
  const totalBarW = 442;
  const stackedBar = langs
    .map((l, idx) => {
      const w = idx === langs.length - 1 ? 24 + totalBarW - barX : Math.max(8, Math.round((l.pct / 100) * totalBarW));
      const color = LANG_COLORS[l.name] || THEME.sky;
      const rect = `<rect x="${barX}" y="58" width="${w}" height="10" fill="${color}"/>`;
      barX += w;
      return rect;
    })
    .join('');

  const rows = langs
    .map((l, i) => {
      const y = 98 + i * 26;
      const color = LANG_COLORS[l.name] || THEME.sky;
      return `
      <circle cx="30" cy="${y - 4}" r="4.5" fill="${color}"/>
      <text x="44" y="${y}" fill="${THEME.text}" font-family="${THEME.sans}" font-size="13" font-weight="600">${escapeXml(l.name)}</text>
      <rect x="180" y="${y - 8}" width="210" height="6" rx="3" fill="#27272A"/>
      <rect x="180" y="${y - 8}" width="${Math.max(6, Math.round((l.pct / 100) * 210))}" height="6" rx="3" fill="${color}"/>
      <text x="466" y="${y}" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="12">${l.pct}%</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="490" height="230" viewBox="0 0 490 230" fill="none">
  <rect width="490" height="230" rx="18" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <text x="24" y="34" fill="${THEME.violet}" font-family="${THEME.mono}" font-size="11.5" font-weight="700" letter-spacing="1.4">LANGUAGE DISTRIBUTION</text>
  <clipPath id="bar-clip"><rect x="24" y="58" width="442" height="10" rx="5"/></clipPath>
  <g clip-path="url(#bar-clip)">${stackedBar}</g>
  ${rows}
</svg>`;
}

function renderActivity(m) {
  const weeks = m.github.weeks.slice(-34);
  const cellSize = 13;
  const gap = 4.5;
  const startX = 48;
  const startY = 64;

  const cells = weeks
    .map((w, wi) =>
      w.contributionDays
        .map((d, di) => {
          const c = d.contributionCount;
          const x = Math.round((startX + wi * (cellSize + gap)) * 10) / 10;
          const y = Math.round((startY + di * (cellSize + gap)) * 10) / 10;
          if (c === 0) {
            return `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3" fill="#14141A" stroke="#1F1F28" stroke-width="0.7"/>`;
          }
          // Cohesive Cyan-to-Ice luminescence scale (no noisy rainbow)
          const fill =
            c <= 2
              ? '#164E63'
              : c <= 5
              ? '#0891B2'
              : c <= 8
              ? '#06B6D4'
              : '#67E8F9';
          const halo =
            c > 5
              ? `<rect x="${x - 1.5}" y="${y - 1.5}" width="${cellSize + 3}" height="${cellSize + 3}" rx="4" fill="${fill}" opacity="0.2"/>`
              : '';
          const bevel = `<line x1="${x + 2}" y1="${y + 1}" x2="${x + cellSize - 2}" y2="${y + 1}" stroke="#FFFFFF" stroke-opacity="${c > 8 ? '0.65' : '0.25'}" stroke-width="1" stroke-linecap="round"/>`;
          const cls = c > 8 ? ' class="peak-cell"' : '';
          return `${halo}<rect${cls} x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3" fill="${fill}"/>${bevel}`;
        })
        .join('')
    )
    .join('');

  // Smooth Cubic Bezier curve for weekly momentum
  const weekTotals = weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0));
  const maxWeek = Math.max(...weekTotals, 1);
  const spX0 = startX;
  const spW = weeks.length * (cellSize + gap) - gap;
  const spYBase = 218;
  const spH = 24;
  const pts = weekTotals.map((val, i) => [
    Math.round((spX0 + (i / Math.max(weekTotals.length - 1, 1)) * spW) * 10) / 10,
    Math.round((spYBase - (val / maxWeek) * spH) * 10) / 10,
  ]);

  let smoothPath = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const mx = Math.round(((x0 + x1) / 2) * 10) / 10;
    smoothPath += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const areaPath = `${smoothPath} L${pts[pts.length - 1][0]},${spYBase} L${pts[0][0]},${spYBase} Z`;

  const months = ['MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const monthLabels = months
    .map((mon, idx) => `<text x="${startX + idx * 74}" y="54" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="9.5" font-weight="600">${mon}</text>`)
    .join('');

  const legendColors = ['#14141A', '#164E63', '#0891B2', '#06B6D4', '#67E8F9'];
  const legend = legendColors
    .map((col, idx) => `<rect x="${490 + idx * 15}" y="26" width="11" height="11" rx="2.5" fill="${col}" stroke="#27272A" stroke-width="0.6"/>`)
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="236" viewBox="0 0 1000 236" fill="none">
  <defs>
    <linearGradient id="spark-line" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#0891B2"/>
      <stop offset="60%" stop-color="#06B6D4"/>
      <stop offset="100%" stop-color="#67E8F9"/>
    </linearGradient>
    <linearGradient id="spark-area" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#06B6D4" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#06B6D4" stop-opacity="0.0"/>
    </linearGradient>
  </defs>
  <style>
    .peak-cell { animation: peakPulse 2.4s ease-in-out infinite; }
    @keyframes peakPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.7; } }
    @media (prefers-reduced-motion: reduce) { .peak-cell { animation: none; } }
  </style>

  <rect width="1000" height="236" rx="18" fill="${THEME.card}" stroke="${THEME.border}" stroke-width="1.5"/>
  <text x="28" y="36" fill="${THEME.cyan}" font-family="${THEME.mono}" font-size="12" font-weight="700" letter-spacing="1.5">03 // CONTRIBUTION MATRIX</text>

  <text x="456" y="35" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="9.5">LESS</text>
  ${legend}
  <text x="570" y="35" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="9.5">PEAK</text>
  <text x="972" y="36" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10.5">SYNCED ${m.updatedAt}</text>

  <!-- Day & Month Axis Labels -->
  ${monthLabels}
  <text x="28" y="88" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="9">M</text>
  <text x="28" y="123" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="9">W</text>
  <text x="28" y="158" fill="${THEME.dim}" font-family="${THEME.mono}" font-size="9">F</text>

  ${cells}

  <!-- Smooth Cubic Bezier Momentum Wave -->
  <path d="${areaPath}" fill="url(#spark-area)"/>
  <path d="${smoothPath}" fill="none" stroke="url(#spark-line)" stroke-width="2" stroke-linecap="round"/>

  <!-- Right 3-Tile Bento Telemetry Stack -->
  <rect x="676" y="56" width="296" height="68" rx="12" fill="#0B1622" stroke="#164E63"/>
  <text x="694" y="78" fill="${THEME.cyan}" font-family="${THEME.mono}" font-size="10" font-weight="700" letter-spacing="1">TOTAL CONTRIBUTIONS</text>
  <text x="694" y="109" fill="${THEME.text}" font-family="${THEME.sans}" font-size="28" font-weight="900">${m.github.totalContributions}</text>
  <text x="954" y="106" text-anchor="end" fill="#67E8F9" font-family="${THEME.mono}" font-size="11" font-weight="700">ACTIVE</text>

  <rect x="676" y="134" width="142" height="84" rx="12" fill="#0B1622" stroke="#164E63"/>
  <text x="692" y="158" fill="${THEME.sky}" font-family="${THEME.mono}" font-size="10" font-weight="700">CURRENT</text>
  <text x="692" y="194" fill="${THEME.text}" font-family="${THEME.sans}" font-size="26" font-weight="900">${m.github.currentStreak}d</text>
  <text x="692" y="208" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="9.5">STREAK</text>

  <rect x="830" y="134" width="142" height="84" rx="12" fill="#18120B" stroke="#45270A"/>
  <text x="846" y="158" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="10" font-weight="700">BEST</text>
  <text x="846" y="194" fill="${THEME.text}" font-family="${THEME.sans}" font-size="26" font-weight="900">${m.github.longestStreak}d</text>
  <text x="846" y="208" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="9.5">RECORD</text>
</svg>`;
}

function renderCpLeetcode(m) {
  const { total, easy, medium, hard, ranking } = m.leetcode;
  const eW = Math.round((easy / Math.max(total, 1)) * 260);
  const mW = Math.round((medium / Math.max(total, 1)) * 260);
  const hW = Math.max(6, 260 - eW - mW);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="490" height="170" viewBox="0 0 490 170" fill="none">
  <rect width="490" height="170" rx="18" fill="#161109" stroke="#45270A" stroke-width="1.5"/>
  <rect x="0" y="16" width="4" height="138" rx="2" fill="${THEME.amber}"/>
  <text x="24" y="34" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="11.5" font-weight="700" letter-spacing="1.4">LEETCODE // @akesriram</text>
  <text x="466" y="34" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="11">RANK #${Number(ranking).toLocaleString('en-US')}</text>

  <text x="24" y="88" fill="${THEME.text}" font-family="${THEME.sans}" font-size="42" font-weight="900">${total}</text>
  <text x="24" y="108" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="11">PROBLEMS SOLVED</text>

  <g transform="translate(180, 58)">
    <text x="0" y="14" fill="${THEME.emerald}" font-family="${THEME.mono}" font-size="12" font-weight="700">EASY ${easy}</text>
    <text x="95" y="14" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="12" font-weight="700">MED ${medium}</text>
    <text x="195" y="14" fill="${THEME.rose}" font-family="${THEME.mono}" font-size="12" font-weight="700">HARD ${hard}</text>

    <clipPath id="lc-clip"><rect x="0" y="28" width="260" height="10" rx="5"/></clipPath>
    <g clip-path="url(#lc-clip)">
      <rect x="0" y="28" width="${eW}" height="10" fill="${THEME.emerald}"/>
      <rect x="${eW}" y="28" width="${mW}" height="10" fill="${THEME.amber}"/>
      <rect x="${eW + mW}" y="28" width="${hW}" height="10" fill="${THEME.rose}"/>
    </g>
    <text x="0" y="64" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="10.5">Arrays • Trees • Graphs • DP • Sliding Window</text>
  </g>
</svg>`;
}

function renderCpCard({ bg, border, accent, platform, handle, bigStat, label, sub }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="490" height="140" viewBox="0 0 490 140" fill="none">
  <rect width="490" height="140" rx="18" fill="${bg}" stroke="${border}" stroke-width="1.5"/>
  <rect x="0" y="16" width="4" height="108" rx="2" fill="${accent}"/>
  <text x="24" y="34" fill="${accent}" font-family="${THEME.mono}" font-size="11.5" font-weight="700" letter-spacing="1.4">${escapeXml(platform)}</text>
  <text x="466" y="34" text-anchor="end" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="11">${escapeXml(handle)}</text>
  <text x="24" y="84" fill="${THEME.text}" font-family="${THEME.sans}" font-size="28" font-weight="800">${escapeXml(bigStat)}</text>
  <text x="24" y="110" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="11">${escapeXml(label)} • ${escapeXml(sub)}</text>
</svg>`;
}

function renderProjectCard({ name, tag, desc, lang, stars, accent, bg, border }) {
  const langColor = LANG_COLORS[lang] || THEME.sky;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="490" height="156" viewBox="0 0 490 156" fill="none">
  <rect width="490" height="156" rx="18" fill="${bg}" stroke="${border}" stroke-width="1.5"/>
  <rect x="20" y="20" width="122" height="22" rx="6" fill="${THEME.bg}" stroke="${accent}" stroke-opacity="0.6"/>
  <text x="81" y="35" text-anchor="middle" fill="${accent}" font-family="${THEME.mono}" font-size="10" font-weight="700">${escapeXml(tag)}</text>
  <text x="468" y="35" text-anchor="end" fill="${THEME.amber}" font-family="${THEME.mono}" font-size="11" font-weight="700">★ ${stars}</text>

  <text x="20" y="72" fill="${THEME.text}" font-family="${THEME.sans}" font-size="20" font-weight="800">${escapeXml(name)}</text>
  <text x="20" y="98" fill="${THEME.muted}" font-family="${THEME.sans}" font-size="13">${escapeXml(desc)}</text>

  <circle cx="26" cy="128" r="5" fill="${langColor}"/>
  <text x="38" y="132" fill="${THEME.text}" font-family="${THEME.mono}" font-size="11.5">${escapeXml(lang)}</text>
  <text x="468" y="132" text-anchor="end" fill="${accent}" font-family="${THEME.mono}" font-size="11" font-weight="700">VIEW REPO ↗</text>
</svg>`;
}

function renderButton(label, accent) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="136" height="42" viewBox="0 0 136 42" fill="none">
  <rect x="1" y="1" width="134" height="40" rx="10" fill="${THEME.card}" stroke="${accent}" stroke-opacity="0.7" stroke-width="1.5"/>
  <circle cx="18" cy="21" r="4" fill="${accent}"/>
  <text x="76" y="25" text-anchor="middle" fill="${THEME.text}" font-family="${THEME.mono}" font-size="11.5" font-weight="700">${escapeXml(label)}</text>
</svg>`;
}

function renderFooter() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="84" viewBox="0 0 1000 84" fill="none">
  <defs>
    <linearGradient id="foot-aurora" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${THEME.amber}"/>
      <stop offset="35%" stop-color="${THEME.rose}"/>
      <stop offset="70%" stop-color="${THEME.indigo}"/>
      <stop offset="100%" stop-color="${THEME.cyan}"/>
    </linearGradient>
  </defs>
  <rect width="1000" height="84" rx="18" fill="${THEME.bg}" stroke="${THEME.border}" stroke-width="1.5"/>
  <rect x="0" y="80" width="1000" height="4" rx="2" fill="url(#foot-aurora)"/>
  <text x="500" y="38" text-anchor="middle" fill="${THEME.text}" font-family="${THEME.sans}" font-size="15" font-weight="700" letter-spacing="0.5">
    ENGINEERED BY AKE SRIRAM • LEARN WITH CURIOSITY • SHIP WITH PURPOSE
  </text>
  <text x="500" y="60" text-anchor="middle" fill="${THEME.muted}" font-family="${THEME.mono}" font-size="11">
    AUTO-UPDATED VIA GITHUB ACTIONS • BENTO NEURAL DESIGN SYSTEM
  </text>
</svg>`;
}

async function main() {
  const m = await gatherMetrics();

  const files = {
    'hero.svg': renderHero(m),
    'about.svg': renderAbout(),
    'stack.svg': renderStack(),
    'github-stats.svg': renderGithubStats(m),
    'languages.svg': renderLanguages(m),
    'activity.svg': renderActivity(m),
    'cp-leetcode.svg': renderCpLeetcode(m),
    'cp-codeforces.svg': renderCpCard({
      bg: '#0B1320',
      border: '#1E3A5F',
      accent: THEME.sky,
      platform: 'CODEFORCES',
      handle: `@${m.codeforces.handle}`,
      bigStat: m.codeforces.rank,
      label: `Rating: ${m.codeforces.rating}`,
      sub: `Max: ${m.codeforces.maxRating}`,
    }),
    'cp-codechef.svg': renderCpCard({
      bg: '#130D1E',
      border: '#4C1D95',
      accent: THEME.violet,
      platform: 'CODECHEF',
      handle: '@akesriram_2007',
      bigStat: 'Active Coder',
      label: 'Rated Contests',
      sub: 'Java & C++',
    }),
    'cp-gfg.svg': renderCpCard({
      bg: '#091712',
      border: '#065F46',
      accent: THEME.emerald,
      platform: 'GFG & HACKERRANK',
      handle: '@akesriram',
      bigStat: 'DSA & Core CS',
      label: 'GeeksforGeeks',
      sub: 'HackerRank @akesurekha',
    }),
    'project-jarvis.svg': renderProjectCard({
      name: 'JARVIS',
      tag: 'AI ASSISTANT',
      desc: 'Intelligent desktop & voice automation assistant built for productivity.',
      lang: 'Python',
      stars: 0,
      accent: THEME.cyan,
      bg: '#0B151E',
      border: '#164E63',
    }),
    'project-command-center.svg': renderProjectCard({
      name: 'developer-command-center',
      tag: 'DEV TOOLING',
      desc: 'Unified developer workflow dashboard and command hub.',
      lang: 'JavaScript',
      stars: 1,
      accent: THEME.violet,
      bg: '#130E1D',
      border: '#4C1D95',
    }),
    'project-smarteducation.svg': renderProjectCard({
      name: 'smarteducation',
      tag: 'ANDROID / EDTECH',
      desc: 'Modern smart learning mobile application engineered in Kotlin.',
      lang: 'Kotlin',
      stars: 1,
      accent: THEME.emerald,
      bg: '#091712',
      border: '#065F46',
    }),
    'project-synapcraft.svg': renderProjectCard({
      name: 'SynapCraft',
      tag: 'FULL-STACK WEB',
      desc: 'Interactive modern web application with clean JavaScript architecture.',
      lang: 'JavaScript',
      stars: 0,
      accent: THEME.rose,
      bg: '#180D15',
      border: '#701A3E',
    }),
    'project-masteria.svg': renderProjectCard({
      name: 'masteria',
      tag: 'KOTLIN APP',
      desc: 'Mastery & skill-building application crafted with clean Kotlin code.',
      lang: 'Kotlin',
      stars: 1,
      accent: THEME.amber,
      bg: '#161109',
      border: '#45270A',
    }),
    'project-gamehub.svg': renderProjectCard({
      name: 'gamehub',
      tag: 'JAVA GAMING',
      desc: 'Object-oriented Java game collection and interactive hub.',
      lang: 'Java',
      stars: 1,
      accent: THEME.sky,
      bg: '#0B1320',
      border: '#1E3A5F',
    }),
    'btn-portfolio.svg': renderButton('PORTFOLIO', THEME.cyan),
    'btn-github.svg': renderButton('GITHUB', THEME.text),
    'btn-leetcode.svg': renderButton('LEETCODE', THEME.amber),
    'btn-codeforces.svg': renderButton('CODEFORCES', THEME.sky),
    'btn-codechef.svg': renderButton('CODECHEF', THEME.violet),
    'btn-gfg.svg': renderButton('GFG', THEME.emerald),
    'btn-hackerrank.svg': renderButton('HACKERRANK', THEME.rose),
    'footer.svg': renderFooter(),
  };

  for (const [filename, svg] of Object.entries(files)) {
    fs.writeFileSync(path.join(CARDS_DIR, filename), svg, 'utf8');
  }

  console.log(`Generated ${Object.keys(files).length} SVG cards in ${CARDS_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
