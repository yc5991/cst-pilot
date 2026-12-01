import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { levelName, truncateBrief } from "./home/extensions/diagnostics/eventlog-core.ts";

const reportPath = resolve(process.argv[2] || "cst-demo-report.html");
const disk = { totalGiB: 256, freeGiB: 12 };
const event = { level: 3, message: "示例磁盘的可用空间低于 10%。" };
const checks = [
  ["磁盘空间", `可用 ${disk.freeGiB} / ${disk.totalGiB} GiB（${Math.round(100 * disk.freeGiB / disk.totalGiB)}%）`],
  ["系统日志", `${levelName(event.level)} · ${truncateBrief(event.message)}`],
  ["后续处理", "检查占用空间较大的文件，清理后重新测量。"],
];
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const rows = checks.map(([name, value]) => `<tr><th scope="row">${escape(name)}</th><td>${escape(value)}</td></tr>`).join("\n");
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CST Pilot 离线演示报告</title><style>body{font:16px/1.6 system-ui;max-width:48rem;margin:3rem auto;padding:0 1rem}th,td{border-bottom:1px solid #ccc;padding:.6rem;text-align:left}</style><main><h1>CST Pilot 离线演示报告</h1><p>以下结果使用虚构设备数据。运行演示时不采集本机信息。</p><table>${rows}</table></main></html>`;
await writeFile(reportPath, html, { flag: "wx" });
console.table(checks.map(([check, result]) => ({ check, result })));
console.log(reportPath);
