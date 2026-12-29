export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_VERSION = '1.2.0';

/**
 * 每次发布新功能只需在最顶部新增一条版本记录，
 * 你和家人下次打开 App 时就会自动收到更新公告弹窗。
 */
export const CHANGELOG: ReleaseNote[] = [
  {
    version: '1.2.0',
    date: '2026-12-29',
    title: '支持家庭多人同步 & 更新公告推送',
    highlights: [
      '👨‍👩‍👧 家庭协作升级：支持设置记录人昵称，每条记录自动标注是谁打卡的，再也不怕重复喂猫',
      '☁️ 自动云同步与智能合并：多人同时打卡自动合并记录、互不覆盖；支持一键生成家人邀请链接',
      '📢 新增版本更新公告弹窗与系统通知开关，以后上线新功能第一时间通知大家',
      '🎨 新增 iOS 专用高清 PNG 桌面图标，支持随时替换为你家小猫的专属头像',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-29',
    title: '正式更名为「杨旺旺の喵」',
    highlights: [
      '🐾 品牌更名为「杨旺旺の喵」，同步更新顶部标题与 iPhone 主屏名称',
      '⚡ 支持一句话智能速记、动态周期提醒、统计图表与 14 天就医摘要',
    ],
  },
];

export function hasUnseenUpdate(lastSeenVersion: string | null): boolean {
  return lastSeenVersion !== APP_VERSION;
}
