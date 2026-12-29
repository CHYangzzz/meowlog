export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  highlights: string[];
}

export const APP_VERSION = '1.3.0';

/**
 * 每次发布新功能只需在最顶部新增一条版本记录，
 * 你和家人下次打开 App 时就会自动收到更新公告弹窗。
 */
export const CHANGELOG: ReleaseNote[] = [
  {
    version: '1.3.0',
    date: '2026-12-29',
    title: '新增语音速记 & 周期频率一键修改',
    highlights: [
      '🎙️ 新增中文语音输入：首页速记栏与记录备注栏均支持点麦克风直接说话打卡，支持口语中文数字（如「喝了五十毫升骗水」「喂了八十克巅峰罐头五星」「称重四点三公斤」）',
      '⏱️ 首页周期提醒新增「每X天 ✎」快捷按钮和「全部周期」展开，随时在 App 里 1 秒修改驱虫、剪指甲、疫苗等提醒频率并自动同步给家人',
    ],
  },
  {
    version: '1.2.1',
    date: '2026-12-29',
    title: 'iPhone 主屏自动接入家庭云同步',
    highlights: [
      '☁️ 修复 iOS 主屏独立存储沙盒导致的未自动同步问题：现在打开桌面图标即自动开启家庭云同步并显示「已同步」',
      '🤝 升级多人合并规则：修改小猫档案、增删自定义模块时按最新修改时间合并，再也不会互相覆盖',
    ],
  },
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
