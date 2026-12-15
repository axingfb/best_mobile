// S Bet 本地演示用户。只改这个文件，保存后刷新。请只填写虚构资料。
// 自由组合时保持 preset 为 'custom'。例如已认证、可提现的黄金用户，
// 把 kyc、wagering、vip.tier 分别改为 'approved'、'complete'、'gold'。
export const playerConfig = {
  preset: 'custom',          // 换整套账号只改这一项，选项见文件末尾
  kyc: 'approved',              // basic 未提交 | review 审核中 | approved 已通过 | rejected 需重提
  wagering: 'partial',        // active 多笔未完成 | partial 部分完成 | complete 全部完成 | empty 从未有任务
  vip: {
    tier: 'gold',            // none | bronze | silver | gold | platinum | diamond
    lifetimeXp: null,        // null 自动匹配等级。要按累计经验推算等级，将 tier 设为 null
    monthlyXp: null,         // 可单独填本月经验，例如 200，最多等于累计经验
  },

  // 个人资料与安全。true 开启，false 关闭
  displayName: 'Axing',
  memberId: 'SB-0216',
  maskedPhone: '+63 905 •••• 111',
  loginPasswordSet: true,
  walletPasswordSet: false,  // true 时初始演示钱包密码为 123456
  restricted: false,         // 账号受限，暂停钱包操作
  dailyLimit: 500,           // 100 | 250 | 500 | 1000

  // 钱包与任务
  balance: null,             // PHP，可填 0、5、2840.50 等。null 随流水场景匹配余额
  processingWithdrawal: false, // 一笔处理中提现，通常为 PHP 250，冻结额不超过余额
  checkedIn: false,          // 今日是否已签到
  freeSpinsClaimed: false,   // 今日活动免费旋转是否已领取
  sampleHistory: true,       // 是否预填历史交易、注单、活动奖励和下级代理业绩。流水关联订单和实际演示操作仍会保留
  // wagering 还支持 cleared 清零取消 | redeposit 清零后再充值 | threshold 刚好 10
  // low 低于 10 自动取消 | unsettled 低于 10 但有未结算注单。演示边界时请保留 balance 为 null

  // 游戏、消息和邀请
  recentGames: 4,            // 最近玩的数量，0 表示没有记录。也可填游戏 ID 数组，如 ['stake-plinko']
  favorites: 4,              // 收藏数量或游戏 ID 数组
  inbox: 'mixed',            // mixed 部分未读 | read 全部已读 | unread 全部未读 | empty 空收件箱
  referral: 'active',        // empty 无好友 | locked 未解锁 | unlocked 刚解锁 | active 有佣金
                             // zero 本周无佣金 | auto 自动入账

  // 代理。例：isAgent 设为 true、subAgentCount 设为 3，打开 Affiliate → Sub-agents 查看。
  isAgent: false,            // true 已通过的代理 | false 普通会员。仅旧配置未填此项时，referral: 'agent' 决定代理身份
  subAgentCount: 3,          // 初始直属下级代理数，填非负整数。普通会员忽略，0 可演示空列表

  revision: 1,               // 想用同一套自定义参数重新开始，数字加 1 即可
};

// preset 选整套样例时，以上自定义字段暂停生效。改回 'custom' 可继续自由组合。
// guest 游客 | new-player 新用户 | recent 回访 | unverified 审核中 | kyc-rejected 驳回
// low-balance 低余额 | processing 提现处理中 | restricted 受限 | vip 存量白金用户
// vip-join 即将升级 | vip-silver 白银 | vip-gold 黄金 | vip-diamond 钻石
// vip-week 跨级周奖 | vip-restore 月末保级 | vip-release 奖励发放
// affiliate-member 普通会员 | affiliate-direct 直属会员 | affiliate-basic 待认证
// affiliate-pending 代理审核 | affiliate-platform 平台审核 | affiliate-rejected 被拒
// affiliate-a、affiliate-b、affiliate-c、affiliate-d 多级代理 | affiliate-suspended 暂停
// 邀请专用样例可用 invite- 加 referral 的选项，例如 'invite-locked'。
