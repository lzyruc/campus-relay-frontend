# 校园接力 Campus Relay

人大中关村校区 / 通州校区校园物品代领与校园帮办平台 —— 数据库系统概论课程项目。

## 快速开始

```bash
npm install
npm run dev      # 开发服务器 http://localhost:3000
npm run build    # 生产构建
npm start        # 运行生产构建
```

## 技术栈

- **Next.js 16**（App Router）+ **React 19**
- **Tailwind CSS v4**（`@theme` 定义设计令牌）
- **Motion**（`motion/react`）做入场与转场动画
- **GSAP + Lenis** 做滚动叙事
- **Web Crypto API**（PBKDF2-SHA256）做前端密码校验

## 目录结构

```
src/
├── app/                    # 路由
│   ├── page.tsx            # 首页（Hero / 滚动叙事 / 地图发现 / 角色 / 页脚）
│   ├── hall/               # 委托大厅
│   ├── publish/            # 发布委托（四步表单）
│   ├── my-relay/           # 我的接力
│   ├── order/[id]/         # 订单详情
│   ├── account/            # 我的账户
│   ├── admin/              # 管理台
│   ├── login/ register/    # 登录 / 注册
│   ├── m-preview/          # 开发辅助：移动端预览（iframe 视口）
│   └── m-audit/            # 开发辅助：移动端布局体检
├── components/             # 页面组件
├── lib/
│   ├── campus.ts           # 数据聚合与类型定义（单一数据入口）
│   ├── campus-geo.json     # 校区几何数据
│   ├── map-colors.ts       # 片区配色
│   ├── auth.ts             # PBKDF2 校验 + 会话 Hook
│   ├── auth-service.ts     # 登录 / 注册服务层
│   └── data/*.json         # 17 张关系表的 JSON 镜像
└── app/globals.css         # 设计令牌与基础样式
```

## 认证设计

密码采用 **PBKDF2-SHA256 / 310000 次迭代 / 16 字节随机盐**（种子数据里的历史哈希为 120000 次，校验时按哈希自带参数解析），存储格式：

```
pbkdf2_sha256$<iterations>$<hex_salt>$<hex_digest>
```

该格式与原始 MySQL 数据包 `Student.csv` / `Administrator.csv` 中的
`password_hash` **完全一致**，`scripts/verify_pbkdf2.py` 可逐字节验证。

- 前端用 `crypto.subtle.deriveBits` 计算，与 Python `hashlib.pbkdf2_hmac` 等价
- `scripts/inject_passwords.py` 负责把哈希从原始 CSV 注入到前端 JSON
- 后端接入时只需替换 `src/lib/auth-service.ts` 里的数据来源，
  `AuthShell` 与 `Nav` 的调用方式不变

**课程测试账号**

| 角色 | 学号（登录账号） | 密码 |
|---|---|---|
| 学生 | `2024000001` | `RucDemo!2026` |
| 学生 | `2024000199` | `RucDemo!2026` |
| 管理员 | `2024000501`（张奕驰） | `sjk100` |

> 三端统一使用 **10 位学号 + 密码** 登录。学号是账户主码且唯一；
> 用户名允许重名。管理员使用自己在 `Student` 表中关联的学号登录。

## 管理员的两种身份

**管理员也是普通人**——他们同样可以发布委托、接单、拥有钱包余额与信誉分，
只是在这些普通用户的权利之上，额外多了「审理申诉」的权限。

实现方式是在 `Administrator` 表上增加一个外键：

```sql
CREATE TABLE `Administrator` (
  admin_id BIGINT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  student_id VARCHAR(20) NOT NULL UNIQUE,
  FOREIGN KEY(student_id) REFERENCES `Student`(student_id)
) ENGINE=InnoDB;
```

管理员账号与其学生账户是 **1:1** 关联：

| 管理员账号 | 姓名 | 关联学号（登录账号） |
|---|---|---|
| `admin_zyc` | 张奕驰 | `2024000501` |
| `admin_wjy` | 吴佳忆 | `2024000502` |
| `admin_swj` | 孙炜杰 | `2024000503` |
| `admin_tex` | 汤恩欣 | `2024000504` |
| `admin_lzy` | 刘梓昱 | `2024000505` |

- 学生账户负责承载发布 / 接单 / 钱包 / 信誉等业务数据，
  因此 `Task.publisher_id`、`TaskAcceptance.acceptor_id`、
  `CurrencyLedger.student_id` 这些外键无需为管理员另开特例。
- 管理员身份只负责申诉审理，`AdminGuard` 仍按 `role === "admin"` 放行管理台。
- 会话里同时保存 `id`（登录账号）与 `studentId`（学号）：
  前者用于判角色，后者用于所有业务操作。

生成与同步脚本：

```bash
python scripts/add_admin_students.py        # 建学生账户 + INITIAL 赠予 + 账本
python scripts/sync_mysql_admin_students.py # Administrator 表结构加 student_id
python scripts/sync_mysql_admin_rows.py     # 补 15 行数据到 MySQL 数据包
python scripts/verify_sql_package.py        # 校验数据包括号配平与行数
```

## 响应式策略

移动优先 + `sm:` / `lg:` / `xl:` 断点向上适配，**同一套代码**在桌面与手机上自动切换，
不需要单独的移动端路由或子域名。

| 断点 | 宽度 | 典型变化 |
|---|---|---|
| 默认 | < 640px | 单列堆叠、横向滚动筛选条、触摸目标 ≥ 44px |
| `sm:` | ≥ 640px | 双列恢复、票据副券显示 |
| `lg:` | ≥ 1024px | 完整桌面布局、地图吸顶 |
| `xl:` | ≥ 1280px | 大厅左右分栏（地图 1.5 : 列表 1） |

### 开发期移动端工具

- `/m-preview` —— 用 iframe 以 390px 宽度渲染任意页面，媒体查询按 iframe 宽度生效
- `/m-audit` —— 自动检测横向溢出、触摸目标过小、字号过小

## 数据来源

- 地点数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL)
- 其余为课程项目自建的模拟数据，共 17 张关系表、30,840 条记录
- 前端种子数据中的学生 ID 已统一为 10 位学号口径（`2024` + 6 位序号，
  如 `S000001 → 2024000001`），与三端登录 / 注册保持一致

## scripts/

| 脚本 | 作用 |
|---|---|
| `inject_passwords.py` | 把原始 CSV 的 `password_hash` 注入前端 JSON |
| `verify_pbkdf2.py` | 校验前端 PBKDF2 参数与后端一致 |
| `verify_pbkdf2` 结果 | 已知密码可复现原哈希，逐字节比对 |

## 本地联调

网页和小程序共用 `backend` 的 FastAPI 服务。先在 `backend` 目录运行
`.venv\Scripts\python.exe run.py --port 8000`。默认用内存演示数据，重启会清空本轮测试数据。
网页在本目录运行 `npm run dev -- --hostname 127.0.0.1 --port 3010`，再打开
`http://127.0.0.1:3010/hall`。同源代理默认连接 `127.0.0.1:8000`，可用
`RELAY_BACKEND_URL` 指定其他后端。

微信开发者工具导入本目录（包含 `project.config.json`），开发版连接本机的
`http://127.0.0.1:8000`。体验版和正式版需要在 `miniprogram/utils/config.js`
填写可访问的 HTTPS 地址，再配置微信公众平台的 request、uploadFile 和 downloadFile 合法域名。

目前服务端支持账号密码登录、地图地点和委托读取、发布、接单、履约与凭证、
联系方式授权、评价与申诉通过或驳回。账户注销、修改联系方式、手动调信誉分、
申诉单独回复与补偿、通知推送及追加报酬历史暂无服务端链路。
