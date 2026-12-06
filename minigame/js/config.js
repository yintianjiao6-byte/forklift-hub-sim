'use strict';

// =========================================================================
// 1. EXACT FLOORPLAN (2360 x 1000) & GAME CONSTANTS
// =========================================================================
const WORLD_W = 2360;
const WORLD_H = 1000;

const ZONE_META = [
  { id: 'A', x: 110,  color: '#ef4444', dark: '#991b1b' },
  { id: 'B', x: 558,  color: '#3b82f6', dark: '#1e40af' },
  { id: 'C', x: 1006, color: '#10b981', dark: '#065f46' },
  { id: 'D', x: 1454, color: '#f59e0b', dark: '#92400e' },
  { id: 'E', x: 1902, color: '#a855f7', dark: '#581c87' }
];

const COL_W = 116;

const ROW_SPECS = [
  { row: 0, y: 52,  h: 176, nums: ['01', '02', '03'] },
  { row: 1, y: 310, h: 130, nums: ['04', '05', '06'] },
  { row: 2, y: 522, h: 130, nums: ['07', '08', '09'] },
  { row: 3, y: 734, h: 214, nums: ['10', '11', '12'] }
];

const H_AISLES = [
  { y: 228, h: 82, mid: 269 },
  { y: 440, h: 82, mid: 481 },
  { y: 652, h: 82, mid: 693 }
];

const V_AISLES = [
  { x: 458,  w: 100, mid: 508 },
  { x: 906,  w: 100, mid: 956 },
  { x: 1354, w: 100, mid: 1404 },
  { x: 1802, w: 100, mid: 1852 }
];

const STAGING_ZONES = [
  {
    id: 'WAIT-C', label: '待叉区', sub: 'C区北月台',
    x: 1006 + COL_W, y: 52, w: COL_W * 2, h: 176, side: 'top',
    slots: [
      { id: 'WC-1', x: 1006 + COL_W + 44,  y: 102 },
      { id: 'WC-2', x: 1006 + COL_W + 116, y: 102 },
      { id: 'WC-3', x: 1006 + COL_W + 188, y: 102 }
    ]
  },
  {
    id: 'WAIT-B', label: '待叉区', sub: 'B区南月台',
    x: 558 + COL_W, y: 734, w: COL_W * 2, h: 214, side: 'bottom',
    slots: [
      { id: 'WB-1', x: 558 + COL_W + 44,  y: 892 },
      { id: 'WB-2', x: 558 + COL_W + 116, y: 892 },
      { id: 'WB-3', x: 558 + COL_W + 188, y: 892 }
    ]
  },
  {
    id: 'WAIT-D', label: '待叉区', sub: 'D区南月台',
    x: 1454 + COL_W, y: 734, w: COL_W * 2, h: 214, side: 'bottom',
    slots: [
      { id: 'WD-1', x: 1454 + COL_W + 44,  y: 892 },
      { id: 'WD-2', x: 1454 + COL_W + 116, y: 892 },
      { id: 'WD-3', x: 1454 + COL_W + 188, y: 892 }
    ]
  }
];

const ALL_SLOTS = [];
STAGING_ZONES.forEach(z => z.slots.forEach(s => ALL_SLOTS.push(s)));

const BAYS = [];
ZONE_META.forEach(z => {
  ROW_SPECS.forEach(r => {
    for (let c = 0; c < 3; c++) {
      const num = r.nums[c];
      const id = z.id + num;
      if (id === 'C02' || id === 'C03' || id === 'B11' || id === 'B12' || id === 'D11' || id === 'D12') {
        continue;
      }
      const bx = z.x + c * COL_W;
      const by = r.y;
      const bw = COL_W;
      const bh = r.h;
      BAYS.push({
        id, zone: z.id, row: r.row, color: z.color, dark: z.dark,
        x: bx, y: by, w: bw, h: bh,
        solid: { x: bx + 6, y: by + 6, w: bw - 12, h: bh - 12 }
      });
    }
  });
});

const STATIC_WALLS = [
  { x: 0,    y: 0,   w: 110,  h: WORLD_H, kind: 'office' },
  { x: 2250, y: 0,   w: 110,  h: WORLD_H, kind: 'charger' },
  { x: 110,  y: 0,   w: 2140, h: 52,      kind: 'dock-north' },
  { x: 110,  y: 948, w: 2140, h: 52,      kind: 'dock-south' }
];

const DIFFICULTIES = {
  day: {
    id: 'day', name: '☀️ 白班', shortName: '白班', desc: '2台车·货少路宽',
    aiCount: 2, aiSpeedMult: 0.84, workerCount: 3, captainCount: 1, palletStock: 6,
    dualChance: 0.35, farMixChance: 0.25,
    nightLighting: false, peakMode: false,
    accent: '#22c55e',
    startLine: '白班真舒服，车少人少，慢慢叉赚零花钱！'
  },
  night: {
    id: 'night', name: '🌙 晚班', shortName: '晚班', desc: '5台车·通宵干线',
    aiCount: 5, aiSpeedMult: 1.00, workerCount: 6, captainCount: 2, palletStock: 7,
    dualChance: 0.58, farMixChance: 0.38,
    nightLighting: true, peakMode: false,
    accent: '#facc15',
    startLine: '又熬通宵晚班，干线车全靠台了，打起精神！'
  },
  d11: {
    id: 'd11', name: '🔥 双十一', shortName: '双十一', desc: '8台车·全仓爆仓',
    aiCount: 8, aiSpeedMult: 1.22, workerCount: 8, captainCount: 3, palletStock: 9,
    dualChance: 0.78, farMixChance: 0.52,
    nightLighting: true, peakMode: true,
    accent: '#ef4444',
    startLine: '好家伙分拨又爆仓了！双十一全厂都是车，冲业绩！'
  }
};

const DURATIONS = [
  { sec: 120, label: '2 分钟', desc: '极速冲刺' },
  { sec: 180, label: '3 分钟', desc: '标准(推荐)' },
  { sec: 300, label: '5 分钟', desc: '高峰加班' }
];

const CAM_MODES = [
  { id: 'close',    label: '🔍特写' },
  { id: 'normal',   label: '📷标准' },
  { id: 'overview', label: '🗺全景' }
];

const AI_ROUTES = [
  { id: 'AI-01', color: '#f97316', speed: 74, points: [{ x: 508, y: 269 }, { x: 1404, y: 269 }, { x: 1404, y: 693 }, { x: 508, y: 693 }] },
  { id: 'AI-02', color: '#06b6d4', speed: 72, points: [{ x: 1852, y: 693 }, { x: 956, y: 693 }, { x: 956, y: 269 }, { x: 1852, y: 269 }] },
  { id: 'AI-03', color: '#ec4899', speed: 70, points: [{ x: 508, y: 481 }, { x: 1852, y: 481 }, { x: 1852, y: 693 }, { x: 508, y: 693 }] },
  { id: 'AI-04', color: '#22c55e', speed: 68, points: [{ x: 956, y: 269 }, { x: 956, y: 481 }, { x: 1404, y: 481 }, { x: 1404, y: 269 }] },
  { id: 'AI-05', color: '#eab308', speed: 72, points: [{ x: 1852, y: 269 }, { x: 1852, y: 481 }, { x: 508, y: 481 }, { x: 508, y: 269 }] },
  { id: 'AI-06', color: '#8b5cf6', speed: 74, points: [{ x: 508, y: 693 }, { x: 508, y: 269 }, { x: 956, y: 269 }, { x: 956, y: 693 }] },
  { id: 'AI-07', color: '#14b8a6', speed: 74, points: [{ x: 1404, y: 269 }, { x: 1852, y: 269 }, { x: 1852, y: 693 }, { x: 1404, y: 693 }] },
  { id: 'AI-08', color: '#f43f5e', speed: 76, points: [{ x: 956, y: 481 }, { x: 1852, y: 481 }, { x: 1852, y: 269 }, { x: 956, y: 269 }] }
];

const WORKER_DEFS = [
  { name: '卸车老王', vest: '#22c55e', x1: 1140, y1: 158, x2: 1335, y2: 158, speed: 32 },
  { name: '卸车小李', vest: '#22c55e', x1: 690,  y1: 816, x2: 888,  y2: 816, speed: 30 },
  { name: '卸车阿强', vest: '#22c55e', x1: 1588, y1: 816, x2: 1785, y2: 816, speed: 30 },
  { name: '理货张哥', vest: '#fb923c', x1: 150,  y1: 256, x2: 440,  y2: 256, speed: 32 },
  { name: '理货赵叔', vest: '#fb923c', x1: 1920, y1: 494, x2: 2220, y2: 494, speed: 32 },
  { name: '装车老陈', vest: '#38bdf8', x1: 1020, y1: 680, x2: 1340, y2: 680, speed: 32 },
  { name: '理货小周', vest: '#fb923c', x1: 580,  y1: 256, x2: 890,  y2: 256, speed: 34 },
  { name: '装车老孙', vest: '#38bdf8', x1: 1470, y1: 494, x2: 1790, y2: 494, speed: 34 }
];

const CAPTAIN_DEFS = [
  { name: '叉车队长老刘', vest: '#dc2626', isCaptain: true, x1: 600,  y1: 468, x2: 1320, y2: 468, speed: 30 },
  { name: '装车队长老周', vest: '#dc2626', isCaptain: true, x1: 1040, y1: 256, x2: 1760, y2: 256, speed: 28 },
  { name: '安全督导老马', vest: '#dc2626', isCaptain: true, x1: 460,  y1: 706, x2: 1220, y2: 706, speed: 32 }
];

const CHARACTERS = [
  {
    id: 'dazhuang', name: '李大壮', jobId: '9527', shortTag: '攒钱哥', title: '攒钱老实人',
    accent: '#facc15', bg1: '#3b2f12', bg2: '#1e293b',
    forkliftColor: '#facc15', helmetColor: '#facc15', vestColor: '#22c55e',
    bio: '刚交完房租花呗还差八百，老家彩礼还没着落，全靠在分拨多叉几托货——每送对一票赚 ¥10，稳住方向盘干就完了！',
    startLine: '工号9527李大壮打卡上班！房租花呗全指望这班多赚十块了，冲！',
    rants: ['房租月底就到期了，再多叉十板货！', '一票十块，再拉两板晚饭加个鸡腿！'],
    posterQuote: '💬 “为了十块钱一票，我在分拨中心稳住了方向盘！”',
    alarmQuote: '💬 “完蛋，房租还没赚够怎么就先拉警报了！”'
  },
  {
    id: 'xiaoma', name: '程小码', jobId: '3500', shortTag: '前P7', title: '大厂毕业转行',
    accent: '#38bdf8', bg1: '#0c2d48', bg2: '#172554',
    forkliftColor: '#38bdf8', helmetColor: '#38bdf8', vestColor: '#f59e0b',
    bio: '35岁前互联网P7，受够了周报、对齐和OKR，转行开平衡重叉车：这里不用写PPT，卸一板立结十块，真香！',
    startLine: '工号3500程小码上线！不用写周报和PPT，卸货立结十块真香！',
    rants: ['这分拨动线设计得比我们老项目代码还像屎山！', '开叉车比改需求快乐多了，卸完就给十块不画饼！'],
    posterQuote: '💬 “35岁大厂毕业转行开叉车，月台比工位香多了！”',
    alarmQuote: '💬 “以前线上出P0，现在分拨拉火警，手气真绝！”'
  },
  {
    id: 'sasa', name: '林飒飒', jobId: '0088', shortTag: '女车神', title: '分拨女车神',
    accent: '#f472b6', bg1: '#4a1235', bg2: '#1e1b4b',
    forkliftColor: '#f472b6', helmetColor: '#f472b6', vestColor: '#facc15',
    bio: '谁说女生开不好平衡重？一把丝滑倒库不蹭墙，全仓大老爷们都在旁边直呼“姐稳点”，今天照样卷翻全场！',
    startLine: '工号0088林飒飒发车！看姐怎么一把丝滑倒库惊呆全仓！',
    rants: ['让让让让！姐这一把甩尾入库帅不帅？', '全仓大老爷们别光看呀，手速跟上姐的节奏！'],
    posterQuote: '💬 “全分拨唯一一把倒库不蹭墙的女车神，不服来战！”',
    alarmQuote: '💬 “女车神也有翻车的一天，姐妹们千万替我保密！”'
  },
  {
    id: 'baibai', name: '王摆摆', jobId: '00后', shortTag: '00后', title: '整顿分拨官',
    accent: '#a78bfa', bg1: '#2e1065', bg2: '#0f172a',
    forkliftColor: '#a78bfa', helmetColor: '#34d399', vestColor: '#38bdf8',
    bio: '00后主打一个绝不内耗，队长画大饼左耳进右耳出；先赚够今晚火锅钱，到点准时跑路，谁也别想让我白干！',
    startLine: '00后王摆摆到岗！主打一个绝不内耗，先赚够火锅钱再说！',
    rants: ['队长画的大饼我可不吃，只认十块钱现结！', '主打一个绝不内耗，赚够火锅钱准时下班！'],
    posterQuote: '💬 “00后整顿分拨：绝不内耗，先赚顿火锅钱就撤！”',
    alarmQuote: '💬 “才摸鱼一秒就拉警报？这破班不上也罢！”'
  },
  {
    id: 'laopao', name: '张老炮', jobId: '0001', shortTag: '老司机', title: '二十年扫地僧',
    accent: '#fb923c', bg1: '#431407', bg2: '#1c1917',
    forkliftColor: '#fb923c', helmetColor: '#f97316', vestColor: '#fde047',
    bio: '开叉车二十年的分拨扫地僧，场里哪块地砖翘边闭眼都门清；年轻人别毛躁，稳中求快才是真车神！',
    startLine: '工号0001张老炮出山！开了二十年叉车，年轻人看着点！',
    rants: ['年轻人别急，稳中求快才是二十年老司机的精髓！', 'B区那块地砖十年前就翘边了，我闭眼都绕得开！'],
    posterQuote: '💬 “二十年老炮出山，这波计件时薪年轻人学着点！”',
    alarmQuote: '💬 “开了二十年叉车，晚节不保栽在摸鱼上了！”'
  }
];
const CHAR_MAP = {};
CHARACTERS.forEach(c => { CHAR_MAP[c.id] = c; });

const RANTS_FAR_MIX = [
  '好家伙，这俩区隔着十万八千里放一块？卸车工闭着眼打的托吧！',
  '离大谱！A配D/E跨场混装，卸车工你是想让我跑马拉松吧！',
  '卸车哥求你善良吧，一东一西叠一块，天天要时效还这么折腾人！',
  '又是跨大区双拼托盘，工资这么低活还这么离谱！'
];
const RANTS_LAYOUT_DUMB = [
  '通道这么窄还这么远，设计师是用脚画的图吧！跑断腿才给10块！',
  '离大谱这么远？！设计这库区的人是不是从来没开过叉车！',
  '妈呀还得横穿整个分拨场，天天要时效，工资这么低谁顶得住！',
  '谁设计的破库区动线啊脑洞太大了，开过去电瓶都要干没电了！'
];
const RANTS_BUMP = [
  '通道这么窄，设计师用脚画的图吧！又扣1分！',
  '怎么天天罚款扣分啊，工资这么低还扣！',
  '哎哟！这破窄道又蹭了一下，又掉1分！',
  '天天要时效还通道这么窄，又白挨1分！'
];
const RANTS_WORKER_HIT = [
  '吓死了！还好人没事，货没破损就行！',
  '妈呀吓我一跳！赶紧看看托盘——还好货没坏，不然赔不起！',
  '吓出一身冷汗！万幸货没事，货损可比扣1分贵多了！',
  '我天吓死我了！还好人没事，货没破损就谢天谢地！'
];
const RANTS_CAPTAIN_HIT = [
  '完蛋！把红马甲队长给铲了，这下真要被穿小鞋了！',
  '队长你别老站通道中间指点江山啊，根本刹不住！',
  '不好意思队长，通道太窄真没刹住，别扣我十块钱啊！',
  '妈呀撞到红马甲了！今晚月度安全奖彻底泡汤！'
];
const CAPTAIN_IDLE_LINES = [
  '抓紧点！干线车催发车了！',
  '今天时效不达标都别下班！',
  '注意 5S！过弯别超速！',
  '谁刚才又蹭货垛了？记一分！',
  '都动起来！别在待叉区磨蹭！'
];
const CAPTAIN_HIT_LINES = [
  '反了天了！连队长都敢铲？',
  '好小子，月底绩效别想要了！',
  '站住！你工号多少，扣分！'
];
const RANTS_VIOLATION_10_LIST = [
  '绝了，总部拍脑袋定规矩的能不能下来开两圈！通道这么窄还天天扣分！',
  '怎么天天罚款锁车啊，总部领导是不是坐办公室坐迷糊了！',
  '系统这么难用，IT 写代码闭着眼敲的吧！破监控还动不动锁车！',
  '这破分拨系统卡成 PPT 了，IT 能不能修修啊，动不动算我违规！'
];
const RANTS_PICKUP_CHAOS = [
  '分拨又爆仓了，这货叉到天亮也叉不完！',
  '外面怎么又压了几十台车在排队，今晚别想下班了！',
  '这波爆仓压成这样，分拨总估计要下课了！',
  '天天要时效，工资这么低，货还越叉越多！'
];
const AMBIENT_DRIVER_RANTS = [
  '天天要时效，工资这么低，怎么还天天罚款！',
  '通道这么窄，设计师是不是没考过叉车证！',
  '这么拼命叉一票才十块，腰都要干酸了！'
];
const D11_EXTRA_RANTS = [
  '双十一爆仓成这样还只给 10 块一票，老板算盘打得太精了！',
  '分拨又爆仓了！外面压了几十台车，分拨总估计要下课了！'
];
const WORKER_IDLE_RANTS = [
  '分拨又爆仓了！',
  '怎么又压了几十台车！',
  '分拨总估计要下课了…',
  '通道这么窄，设计师用脚画的图！',
  '天天要时效，累麻了！',
  '工资这么低还干这么狠！',
  '怎么天天罚款啊！'
];
const RANTS_MONEY = [
  '叮！+10块钱到手，稳！',
  '卸完一票 +¥10，今晚加个卤蛋！',
  '又赚10块，天天要时效累麻了！',
  '妥妥 +10 块，冲下一票！'
];

const TEMPTATION_EVENTS = [
  {
    btnTitle: '😮‍💨 忍不了，躲角落来一口',
    btnDesc: '货垛后面偷偷来一口解解气',
    icon: '🚨',
    title: '触发场区警报 · 游戏结束！',
    sub: '分拨中心一级安全警报已拉响',
    alarmHead: '🚨 滴——呜—— 严禁在场区违规偷懒！',
    alarmBody: '刚躲到货垛后面偷偷来一口，头顶监控探头瞬间爆红！安保队长冲过来当场吊销工牌，本班次计件工资全部泡汤！'
  },
  {
    btnTitle: '🗣️ 找隔壁车手唠会儿八卦',
    btnDesc: '停通道中间鸣笛打招呼顺便吐槽',
    icon: '📢',
    title: '吐槽被传到大群 · 游戏结束！',
    sub: '车队班长与现场主管已火速赶到',
    alarmHead: '🚨 滴——呜—— 严禁堵通道唠嗑脱岗！',
    alarmBody: '你刚把车停通道正中间吐槽排班，对面正好是现场主管的亲表弟！反手录音发了大群，工牌当场被收，工资清零！'
  },
  {
    btnTitle: '📱 停一边偷刷霸总短剧',
    btnDesc: '就看一集《战神归来当叉车王》',
    icon: '📱',
    title: '监控抓拍刷短剧 · 游戏结束！',
    sub: '总部 AI 行为识别摄像头精准锁定',
    alarmHead: '🚨 滴——呜—— 严禁驾驶位看手机！',
    alarmBody: '你刚看到“歪嘴龙王亮出叉车证”的高能反转，头顶 AI 监控瞬间抓拍播报全仓！主管直接把你请出月台，计件费全扣！'
  },
  {
    btnTitle: '💤 钻大货垛死角眯五分钟',
    btnDesc: '太困了，靠着方向盘打个盹',
    icon: '💤',
    title: '睡岗被抓现行 · 游戏结束！',
    sub: '夜班巡检组长手电筒直照驾驶室',
    alarmHead: '🚨 滴——呜—— 严禁在岗睡觉脱岗！',
    alarmBody: '你刚打起呼噜，巡检组长带着督导站在车门口给你录了 15 秒特写！全区通报批评，工牌暂扣，今天白干！'
  },
  {
    btnTitle: '❄️ 溜进办公室蹭空调喝水',
    btnDesc: '进去吹两分钟顺便摸个鱼',
    icon: '❄️',
    title: '擅离岗位撞见领导 · 游戏结束！',
    sub: '分拨经理正在办公室开巡查视频会',
    alarmHead: '🚨 滴——呜—— 高峰期严禁无故离岗！',
    alarmBody: '你刚推开门拿起桌上半瓶冰红茶，正好跟开视频会的总部领导四目相对！当场喜提“休假大礼包”，本班工资作废！'
  },
  {
    btnTitle: '🎧 戴上耳机听电音提神',
    btnDesc: '开最大音量，跟着节奏漂移更快',
    icon: '🎧',
    title: '违规戴耳机作业 · 游戏结束！',
    sub: '安全员吹破哨子你愣是一声没听见',
    alarmHead: '🚨 滴——呜—— 作业区严禁佩戴耳机！',
    alarmBody: '你正跟着动感电音神曲在驾驶座摇头晃脑，身后安全员追着吹了十声哨子你完全没听见！当场红牌罚下，计件费全扣！'
  }
];

const BGM_TRACKS = {
  day: {
    bpm: 114, swing: 0.012,
    kick:  [1,0,0,0, 0,0,1,0, 1,0,1,0, 0,0,0,0], kickVol: 0.48,
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], snareVol: 0.24, tightSnare: true,
    hat:   [1,0,1,1, 1,0,2,0, 1,0,1,1, 1,0,1,0], hatVol: 0.085,
    bassWave: 'triangle', bassCut: 620, bassVol: 0.34, bassLen: 1.8,
    bass: [
      41,0,0,41, 0,0,48,0, 53,0,48,0, 41,0,45,0,
      43,0,0,43, 0,0,50,0, 55,0,50,0, 43,0,47,0,
      40,0,0,40, 0,0,47,0, 52,0,47,0, 40,0,43,0,
      45,0,0,45, 0,0,52,0, 48,0,45,0, 43,0,40,0
    ],
    chordWave: 'triangle', chordVol: 0.16,
    chordSteps: { 2: 2.2, 6: 1.8, 10: 2.2, 14: 1.6 },
    chords: [
      [53, 57, 60, 64],
      [55, 59, 62, 64],
      [52, 55, 59, 62],
      [57, 60, 64, 67]
    ],
    leadWave: 'triangle', leadCut: 2800, leadVol: 0.21,
    melA: {
      0:[69,2.5], 3:[72,2.5], 6:[76,3.2], 10:[74,2], 12:[72,3],
      16:[71,2.5], 19:[74,2.5], 22:[79,3.2], 26:[76,2], 28:[74,3],
      32:[67,2.5], 35:[71,2.5], 38:[74,3.2], 42:[76,3], 46:[74,2],
      48:[72,3.5], 52:[69,3.5], 56:[67,2], 58:[69,2], 60:[72,3.2]
    },
    melB: {
      0:[72,2], 2:[74,2], 4:[76,3.2], 8:[79,2.8], 11:[76,2.5], 14:[72,2],
      16:[74,3.2], 20:[79,2.8], 23:[76,2.5], 26:[74,3], 30:[71,2],
      32:[76,2], 34:[74,2], 36:[71,3.2], 40:[67,3.2], 44:[71,2], 46:[74,2],
      48:[76,2.8], 51:[74,2.8], 54:[72,3.2], 58:[69,4.2]
    }
  },
  night: {
    bpm: 108, swing: 0,
    kick:  [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0], kickVol: 0.52,
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], snareVol: 0.25, tightSnare: false,
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,2,0], hatVol: 0.075,
    bassWave: 'sawtooth', bassCut: 480, bassVol: 0.25, bassLen: 1.7,
    bass: [
      38,0,38,0, 50,0,38,0, 38,0,38,0, 45,0,50,0,
      46,0,46,0, 53,0,46,0, 46,0,46,0, 50,0,46,0,
      48,0,48,0, 55,0,48,0, 48,0,48,0, 52,0,48,0,
      45,0,45,0, 52,0,45,0, 45,0,43,0, 45,0,48,0
    ],
    chordWave: 'sine', chordVol: 0.17,
    chordSteps: { 0: 14.5 },
    chords: [
      [50, 53, 57, 62],
      [46, 50, 53, 58],
      [48, 52, 55, 60],
      [45, 48, 52, 57]
    ],
    arpVol: 0.095,
    arp: [
      [62, 65, 69, 65],
      [58, 62, 65, 62],
      [60, 64, 67, 64],
      [57, 60, 64, 60]
    ],
    leadWave: 'sawtooth', leadCut: 1850, leadVol: 0.15,
    melA: {
      0:[69,5], 6:[65,3.5], 10:[67,2], 12:[69,3.5],
      16:[70,5], 22:[69,3.5], 26:[65,4.5],
      32:[67,5], 38:[64,3.5], 42:[65,2], 44:[67,3.5],
      48:[64,5.5], 54:[60,3.5], 58:[64,4.5]
    },
    melB: {
      0:[74,3.5], 4:[72,2], 6:[69,3.5], 10:[67,2], 12:[69,3.5],
      16:[77,3.5], 20:[74,3.5], 24:[70,3.5], 28:[69,3.5],
      32:[76,3.5], 36:[72,3.5], 40:[67,3.5], 44:[72,3.5],
      48:[69,3.5], 52:[67,3.5], 56:[64,3.5], 60:[67,3.5]
    }
  },
  d11: {
    bpm: 128, swing: 0,
    kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], kickVol: 0.56,
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1], snareVol: 0.26, tightSnare: true,
    hat:   [0,0,2,0, 0,0,2,0, 0,0,2,0, 0,0,2,1], hatVol: 0.095,
    bassWave: 'sawtooth', bassCut: 680, bassVol: 0.27, bassLen: 1.5,
    bass: [
      40,0,52,0, 40,0,52,0, 40,0,52,0, 47,0,52,0,
      48,0,60,0, 48,0,55,0, 48,0,60,0, 48,0,55,0,
      50,0,62,0, 50,0,57,0, 50,0,62,0, 50,0,57,0,
      47,0,59,0, 47,0,54,0, 47,0,54,0, 47,0,50,0
    ],
    chordWave: 'triangle', chordVol: 0.16,
    chordSteps: { 0: 2.2, 6: 2.2, 12: 2.2 },
    chords: [
      [52, 55, 59, 64],
      [48, 52, 55, 60],
      [50, 54, 57, 62],
      [47, 50, 54, 59]
    ],
    arpVol: 0.09,
    arp: [
      [64, 67, 71, 67],
      [60, 64, 67, 64],
      [62, 66, 69, 66],
      [59, 62, 66, 62]
    ],
    leadWave: 'sawtooth', leadCut: 2700, leadVol: 0.17,
    melA: {
      0:[76,2.5], 3:[79,2.5], 6:[78,2], 8:[76,2.5], 11:[71,2.5], 14:[74,2],
      16:[72,2.5], 19:[76,2.5], 22:[79,3.2], 26:[76,2], 28:[72,3],
      32:[74,2.5], 35:[78,2.5], 38:[81,3.2], 42:[78,2], 44:[74,3],
      48:[71,2], 50:[74,2], 52:[78,3.2], 56:[76,2], 58:[74,2], 60:[71,3]
    },
    melB: {
      0:[71,2], 2:[76,2], 4:[79,2], 6:[76,2], 8:[78,2], 10:[79,2], 12:[76,3],
      16:[79,2], 18:[76,2], 20:[72,3.2], 24:[76,2], 26:[79,2], 28:[76,3],
      32:[81,2], 34:[78,2], 36:[74,3.2], 40:[78,2], 42:[81,2], 44:[79,3],
      48:[78,2], 50:[74,2], 52:[71,3.2], 56:[74,2], 58:[76,2], 60:[78,3]
    }
  }
};

// =========================================================================
// SAFE CANVAS HELPERS (100% compatible with iOS/Android WeChat Mini Game)
// =========================================================================
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function pickRand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return mm + ':' + ss;
}

function getRankTitle(money, shiftDuration) {
  const perMin = money / (shiftDuration / 60);
  if (perMin >= 65) return '🏆 分拨中心车神 · 计件天花板！';
  if (perMin >= 45) return '🔥 金牌计件卷王 · 老板最爱！';
  if (perMin >= 25) return '🚚 稳健老司机 · 稳稳拿高薪！';
  if (perMin >= 12) return '👍 合格叉车手 · 再提提速！';
  return '实习摸鱼王 · 明天还得练';
}

// Polyfill-free rounded rect path supporting single radius or [tl, tr, br, bl]
function roundRectPath(g, x, y, w, h, radii) {
  let tl, tr, br, bl;
  if (Array.isArray(radii)) {
    tl = radii[0] || 0;
    tr = radii[1] !== undefined ? radii[1] : tl;
    br = radii[2] !== undefined ? radii[2] : tl;
    bl = radii[3] !== undefined ? radii[3] : tr;
  } else {
    tl = tr = br = bl = radii || 0;
  }
  const maxR = Math.min(w / 2, h / 2);
  tl = Math.min(tl, maxR);
  tr = Math.min(tr, maxR);
  br = Math.min(br, maxR);
  bl = Math.min(bl, maxR);

  g.beginPath();
  g.moveTo(x + tl, y);
  g.lineTo(x + w - tr, y);
  g.quadraticCurveTo(x + w, y, x + w, y + tr);
  g.lineTo(x + w, y + h - br);
  g.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  g.lineTo(x + bl, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - bl);
  g.lineTo(x, y + tl);
  g.quadraticCurveTo(x, y, x + tl, y);
  g.closePath();
}

function drawHazardStripe(g, x, y, w, h) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#eab308'; g.fillRect(x, y, w, h);
  g.fillStyle = '#18181b';
  for (let sx = x - h; sx < x + w + h; sx += 16) {
    g.beginPath();
    g.moveTo(sx, y); g.lineTo(sx + 8, y);
    g.lineTo(sx + 8 - h, y + h); g.lineTo(sx - h, y + h);
    g.closePath(); g.fill();
  }
  g.restore();
}

function wrapTextLines(g, text, maxW) {
  const lines = [];
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const next = cur + ch;
    if (cur.length > 0 && g.measureText(next).width > maxW) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

module.exports = {
  WORLD_W, WORLD_H, ZONE_META, COL_W, ROW_SPECS, H_AISLES, V_AISLES,
  STAGING_ZONES, ALL_SLOTS, BAYS, STATIC_WALLS,
  DIFFICULTIES, DURATIONS, CAM_MODES, AI_ROUTES, WORKER_DEFS, CAPTAIN_DEFS,
  CHARACTERS, CHAR_MAP,
  RANTS_FAR_MIX, RANTS_LAYOUT_DUMB, RANTS_BUMP, RANTS_WORKER_HIT, RANTS_CAPTAIN_HIT,
  CAPTAIN_IDLE_LINES, CAPTAIN_HIT_LINES, RANTS_VIOLATION_10_LIST,
  RANTS_PICKUP_CHAOS, AMBIENT_DRIVER_RANTS, D11_EXTRA_RANTS, WORKER_IDLE_RANTS,
  RANTS_MONEY, TEMPTATION_EVENTS, BGM_TRACKS,
  clamp, lerp, wrapAngle, dist, pickRand, formatTime, getRankTitle,
  roundRectPath, drawHazardStripe, wrapTextLines
};
