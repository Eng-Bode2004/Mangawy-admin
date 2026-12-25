import {
  Activity, BarChart3, CloudUpload, Radio, Bell, Bot, Clapperboard, Crown, LayoutDashboard, LayoutTemplate, MessagesSquare, Palette, ScrollText, Settings2, Smartphone, ShieldCheck, Sparkles, Users, BookOpen, KeyRound, Store,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  group: 'Command' | 'Content' | 'People' | 'Growth' | 'System';
  /** true: real backend data; false: sample data until the module's API exists. */
  live: boolean;
  keywords?: string;
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Overview', icon: LayoutDashboard, group: 'Command', live: true, keywords: 'dashboard kpi home live activity' },
  { path: '/analytics', label: 'Analytics', icon: BarChart3, group: 'Command', live: false, keywords: 'intelligence retention funnel cohort heatmap' },
  { path: '/anime', label: 'Anime', icon: Clapperboard, group: 'Content', live: true, keywords: 'series movies seasons episodes video upload link catalogue cast characters voice actors' },
  { path: '/import', label: 'Import & Upload', icon: CloudUpload, group: 'Content', live: true, keywords: 'anime import upload bulk video anilist sync catalogue episodes missing matching jobs storage' },
  { path: '/streaming', label: 'Streaming', icon: Radio, group: 'Content', live: true, keywords: 'providers licenses agreements playback anilist import video catalogue failures' },
  { path: '/manga', label: 'Manga', icon: BookOpen, group: 'Content', live: true, keywords: 'chapters pages pdf upload cover book reader webtoon' },
  { path: '/characters', label: 'Characters', icon: Sparkles, group: 'Content', live: false, keywords: 'cast voice actors popularity' },
  { path: '/curation', label: 'Homepage', icon: LayoutTemplate, group: 'Content', live: true, keywords: 'home page hero banner curation arrange order series movies featured' },
  { path: '/shops', label: 'Shops', icon: Store, group: 'People', live: true, keywords: 'merchants owners sellers approve activate verify reject products orders sales revenue analytics stores' },
  { path: '/creators', label: 'Creators', icon: Palette, group: 'People', live: true, keywords: 'content creator studio approve review series films shorts episodes videos verified trusted storage comments' },
  { path: '/users', label: 'Users', icon: Users, group: 'People', live: true, keywords: 'accounts ban suspend members' },
  { path: '/roles', label: 'Roles & Access', icon: KeyRound, group: 'People', live: true, keywords: 'rbac permissions moderators' },
  { path: '/community', label: 'Community', icon: MessagesSquare, group: 'People', live: false, keywords: 'moderation reports comments reviews clubs' },
  { path: '/ai', label: 'Mangawy AI', icon: Bot, group: 'Growth', live: false, keywords: 'mawy agents prompts llm recommendations' },
  { path: '/finance', label: 'Subscriptions', icon: Crown, group: 'Growth', live: false, keywords: 'plans revenue payments coupons finance' },
  { path: '/app-updates', label: 'App updates', icon: Smartphone, group: 'Growth', live: true, keywords: 'apk android mobile application version release upload force forced optional download' },
  { path: '/marketing', label: 'Notifications', icon: Bell, group: 'Growth', live: false, keywords: 'push email campaigns marketing banners' },
  { path: '/security', label: 'Security', icon: ShieldCheck, group: 'System', live: true, keywords: 'audit log health system api 2fa sessions' },
  { path: '/audit', label: 'Audit Log', icon: ScrollText, group: 'System', live: true, keywords: 'history actions trail' },
  { path: '/system', label: 'System Health', icon: Activity, group: 'System', live: true, keywords: 'database uptime memory backups' },
  { path: '/settings', label: 'Settings', icon: Settings2, group: 'System', live: true, keywords: 'two-factor 2fa password maintenance feature flags platform' },
];

export const NAV_GROUPS: NavItem['group'][] = ['Command', 'Content', 'People', 'Growth', 'System'];
