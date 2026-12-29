import { AppState, RecordTypeDefinition, ThemeColor } from '../types';

export const COLOR_STYLES: Record<
  ThemeColor,
  { bg: string; soft: string; text: string; border: string; ring: string; dot: string }
> = {
  sky: {
    bg: 'bg-sky-500',
    soft: 'bg-sky-50',
    text: 'text-sky-700',
    border: 'border-sky-200',
    ring: 'ring-sky-400',
    dot: '#0ea5e9',
  },
  orange: {
    bg: 'bg-orange-500',
    soft: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-200',
    ring: 'ring-orange-400',
    dot: '#f97316',
  },
  emerald: {
    bg: 'bg-emerald-500',
    soft: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    ring: 'ring-emerald-400',
    dot: '#10b981',
  },
  amber: {
    bg: 'bg-amber-500',
    soft: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    ring: 'ring-amber-400',
    dot: '#f59e0b',
  },
  violet: {
    bg: 'bg-violet-500',
    soft: 'bg-violet-50',
    text: 'text-violet-700',
    border: 'border-violet-200',
    ring: 'ring-violet-400',
    dot: '#8b5cf6',
  },
  rose: {
    bg: 'bg-rose-500',
    soft: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    ring: 'ring-rose-400',
    dot: '#f43f5e',
  },
  teal: {
    bg: 'bg-teal-500',
    soft: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-200',
    ring: 'ring-teal-400',
    dot: '#14b8a6',
  },
  indigo: {
    bg: 'bg-indigo-500',
    soft: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    ring: 'ring-indigo-400',
    dot: '#6366f1',
  },
};

export const BUILTIN_RECORD_TYPES: RecordTypeDefinition[] = [
  {
    id: 'water',
    name: '喝水',
    emoji: '💧',
    color: 'sky',
    builtin: true,
    enabled: true,
    showInQuickBar: true,
    fields: [
      { key: 'amount', label: '饮水量', type: 'number', unit: 'ml', defaultValue: 30, required: true },
      {
        key: 'method',
        label: '方式',
        type: 'select',
        options: ['饮水机', '水碗', '骗水罐头', '针筒喂水'],
        defaultValue: '饮水机',
      },
    ],
    quickPresets: [
      { label: '+30ml 喝水', payload: { amount: 30, method: '饮水机' } },
      { label: '+50ml 骗水', payload: { amount: 50, method: '骗水罐头' } },
    ],
  },
  {
    id: 'food',
    name: '饮食',
    emoji: '🍖',
    color: 'orange',
    builtin: true,
    enabled: true,
    showInQuickBar: true,
    fields: [
      {
        key: 'foodType',
        label: '食物类型',
        type: 'select',
        options: ['主粮', '主食罐', '冻干', '鲜肉/煮鸡胸', '零食猫条'],
        defaultValue: '主粮',
      },
      { key: 'amount', label: '克数', type: 'number', unit: 'g', defaultValue: 40 },
      { key: 'brand', label: '品牌/口味', type: 'text', placeholder: '如：巅峰牛肉、渴望鸡肉' },
      { key: 'rating', label: '适口性', type: 'rating', defaultValue: 5 },
      { key: 'finished', label: '是否光盘', type: 'boolean', defaultValue: true },
    ],
    quickPresets: [
      { label: '喂主粮 40g', payload: { foodType: '主粮', amount: 40, rating: 5, finished: true } },
    ],
  },
  {
    id: 'litter',
    name: '排便/状态',
    emoji: '💩',
    color: 'amber',
    builtin: true,
    enabled: true,
    showInQuickBar: true,
    fields: [
      {
        key: 'stool',
        label: '状态',
        type: 'select',
        options: ['正常成型', '偏软', '拉稀', '偏干/便秘', '吐毛球', '呕吐未消化'],
        defaultValue: '正常成型',
      },
      {
        key: 'urine',
        label: '尿团',
        type: 'select',
        options: ['正常', '偏大', '偏小/频繁', '未观察'],
        defaultValue: '正常',
      },
    ],
    quickPresets: [
      { label: '便便正常', payload: { stool: '正常成型', urine: '正常' } },
    ],
  },
  {
    id: 'deworming',
    name: '驱虫',
    emoji: '💊',
    color: 'emerald',
    builtin: true,
    enabled: true,
    showInQuickBar: true,
    cycleDays: 30,
    fields: [
      {
        key: 'scope',
        label: '驱虫类型',
        type: 'select',
        options: ['内外同驱', '体外驱虫', '体内驱虫'],
        defaultValue: '内外同驱',
      },
      { key: 'medicine', label: '药品名称', type: 'text', placeholder: '如：大宠爱、博来恩、海乐妙' },
      { key: 'adverse', label: '有无不良反应', type: 'boolean', defaultValue: false },
    ],
  },
  {
    id: 'weight',
    name: '体重',
    emoji: '⚖️',
    color: 'violet',
    builtin: true,
    enabled: true,
    showInQuickBar: true,
    cycleDays: 14,
    fields: [
      { key: 'kg', label: '体重', type: 'number', unit: 'kg', defaultValue: 4.2, required: true },
    ],
  },
  {
    id: 'medical',
    name: '疫苗/就医',
    emoji: '🏥',
    color: 'rose',
    builtin: true,
    enabled: true,
    showInQuickBar: false,
    cycleDays: 365,
    fields: [
      { key: 'item', label: '项目名称', type: 'text', placeholder: '如：妙三多、狂犬、年度体检', required: true },
      { key: 'clinic', label: '医院', type: 'text', placeholder: '宠物医院名称' },
      { key: 'cost', label: '费用', type: 'number', unit: '元' },
    ],
  },
  {
    id: 'nails',
    name: '剪指甲',
    emoji: '✂️',
    color: 'teal',
    builtin: false,
    enabled: true,
    showInQuickBar: true,
    cycleDays: 14,
    fields: [
      { key: 'cooperated', label: '今天配合吗', type: 'boolean', defaultValue: true },
      { key: 'reward', label: '奖励了零食', type: 'boolean', defaultValue: true },
    ],
  },
];

function daysAgo(days: number, hours = 10, minutes = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export function createInitialState(): AppState {
  const catId = 'cat-niangao';
  return {
    version: 1,
    isSeed: true,
    activeCatId: catId,
    cats: [
      {
        id: catId,
        name: '年糕',
        emoji: '🐱',
        breed: '英短金渐层',
        birthday: '2024-05-12',
        dailyWaterGoalMl: 180,
        notes: '喜欢流动水和鸡肉罐头，剪指甲要给猫条',
      },
    ],
    recordTypes: BUILTIN_RECORD_TYPES,
    enabledPlugins: ['water-goal-ring', 'food-leaderboard'],
    records: [
      {
        id: 'rec-demo-1',
        catId,
        typeId: 'water',
        timestamp: daysAgo(0, 9, 15),
        payload: { amount: 45, method: '饮水机' },
        note: '起床喝得挺主动',
      },
      {
        id: 'rec-demo-2',
        catId,
        typeId: 'food',
        timestamp: daysAgo(0, 8, 30),
        payload: { foodType: '主食罐', amount: 85, brand: '巅峰牛肉罐', rating: 5, finished: true },
        note: '加了点温水全吃光了',
      },
      {
        id: 'rec-demo-3',
        catId,
        typeId: 'litter',
        timestamp: daysAgo(0, 10, 5),
        payload: { stool: '正常成型', urine: '正常' },
      },
      {
        id: 'rec-demo-4',
        catId,
        typeId: 'water',
        timestamp: daysAgo(1, 14, 20),
        payload: { amount: 150, method: '骗水罐头' },
      },
      {
        id: 'rec-demo-5',
        catId,
        typeId: 'food',
        timestamp: daysAgo(1, 18, 0),
        payload: { foodType: '主食罐', amount: 80, brand: 'K9 鸡肉羊心', rating: 4, finished: true },
      },
      {
        id: 'rec-demo-6',
        catId,
        typeId: 'water',
        timestamp: daysAgo(2, 16, 0),
        payload: { amount: 170, method: '饮水机' },
      },
      {
        id: 'rec-demo-7',
        catId,
        typeId: 'food',
        timestamp: daysAgo(3, 19, 10),
        payload: { foodType: '主食罐', amount: 70, brand: '小李子禽肉', rating: 2, finished: false },
        note: '闻了闻不太爱吃，剩了一半',
      },
      {
        id: 'rec-demo-8',
        catId,
        typeId: 'water',
        timestamp: daysAgo(3, 15, 30),
        payload: { amount: 135, method: '水碗' },
      },
      {
        id: 'rec-demo-9',
        catId,
        typeId: 'weight',
        timestamp: daysAgo(2, 11, 0),
        payload: { kg: 4.35 },
      },
      {
        id: 'rec-demo-10',
        catId,
        typeId: 'weight',
        timestamp: daysAgo(16, 11, 0),
        payload: { kg: 4.22 },
      },
      {
        id: 'rec-demo-11',
        catId,
        typeId: 'weight',
        timestamp: daysAgo(32, 11, 0),
        payload: { kg: 4.1 },
      },
      {
        id: 'rec-demo-12',
        catId,
        typeId: 'deworming',
        timestamp: daysAgo(26, 20, 0),
        payload: { scope: '内外同驱', medicine: '博来恩', adverse: false },
        note: '滴在后颈，没有流口水',
      },
      {
        id: 'rec-demo-13',
        catId,
        typeId: 'nails',
        timestamp: daysAgo(12, 21, 0),
        payload: { cooperated: true, reward: true },
      },
      {
        id: 'rec-demo-14',
        catId,
        typeId: 'medical',
        timestamp: daysAgo(120, 14, 0),
        payload: { item: '妙三多加强针', clinic: '瑞鹏宠物医院', cost: 160 },
      },
    ],
  };
}
