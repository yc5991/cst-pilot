# web/design/fonts

思源黑体（Source Han Sans CN）设计用字体。只服务 Web 设计稿，不进入发行包。

## 文件

| 文件 | 字重 | 大小 | 字体版本 |
|---|---|---|---|
| `SourceHanSansCN-Regular.otf` | Regular（400） | 8,429,224 B | 2.005 |
| `SourceHanSansCN-Medium.otf` | Medium（500） | 8,406,556 B | 2.005 |
| `SourceHanSansCN-Bold.otf` | Bold（700） | 8,569,308 B | 2.005 |

合计 3 个文件、24,205,088 B（约 24.2 MB）。

## 来源

- 上游：Adobe Source Han Sans（思源黑体），<https://github.com/adobe-fonts/source-han-sans>
- 许可证文件：[`OFL.txt`](OFL.txt)，取自上游仓库 `release/LICENSE.txt`
- 版权：Copyright 2014-2025 Adobe, with Reserved Font Name 'Source'
- 版本：字体 name 表 ID 5 = `Version 2.005;addfeatures 5.0.0b21`
- 用途：`DESIGN.md` 与 `web/design/*.pen` 里指定的界面字体，供设计阶段预览

## 许可

以 SIL Open Font License 1.1 分发。再分发时必须随附 [`OFL.txt`](OFL.txt) 的版权声明与许可证全文（OFL 条款 2）。
本目录保留 `OFL.txt` 就是为了满足这一条。字体本身不能单独售卖；本项目对字体未做修改，未使用 Reserved Font Name 'Source' 之外的名称。

## 体积说明

- 三个 OTF 合计约 24.2 MB，是仓库 tracked 体积（约 44 MB）中最大的一块，`.git` 的 pack 也因字体不可压缩而接近同量级。
- 字体不参与 `pack/pack.mjs` 发行（发行清单只取 `agent/`、`doc/`、`pack/`、`pi.cmd`），所以留在这里只增加 clone 成本。
- 后续若要继续缩减仓库体积：改成本地安装字体（系统字体名仍是 `Source Han Sans CN`，设计稿不受影响），或迁到 Git LFS / 设计网盘。两种做法都要动历史与协作者同步，需要维护者决策，本目录暂时保留文件。
