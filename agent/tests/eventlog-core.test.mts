/**
 * eventlog-core 纯函数回归测试（不依赖 Windows / pwsh / pi 宿主）。
 *
 * 覆盖审计 P1-3 点名的三类纯逻辑：
 * - buildSpec 的参数白名单与边界夹紧（注入面）
 * - buildEventQueryCmd 的命令串构建（模型输入只以 base64 数据形式进入）
 * - truncateBrief / levelName 的收敛语义
 *
 * 运行：npm test（匹配 tests 目录下的 test.mts 用例，Node 24 原生剥离类型）。
 * 用 .mts 扩展名是为了明确按 ESM 加载：agent 的 package.json 是 commonjs，
 * 而 eventlog-core.ts 内部使用 ESM 语法。
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildEventQueryCmd,
	buildSpec,
	levelName,
	truncateBrief,
} from "../home/extensions/diagnostics/eventlog-core.ts";

const base64 = (value: string) => Buffer.from(value, "utf8").toString("base64");

test("buildSpec：默认值、去重与夹紧", () => {
	const spec = buildSpec({ logNames: ["System", "System", "Application"], hours: 0, top: 0 });
	assert.deepEqual(spec.logNames, ["System", "Application"]);
	assert.equal(spec.hours, 1, "hours 下界夹紧到 1");
	assert.equal(spec.top, 1, "top 下界夹紧到 1");
	assert.equal(spec.level, undefined);

	const wide = buildSpec({ logNames: ["System"], hours: 99999, top: 9999 });
	assert.equal(wide.hours, 720, "hours 上界夹紧到 720");
	assert.equal(wide.top, 100, "top 上界夹紧到 100");

	const defaults = buildSpec({ logNames: ["System"] });
	assert.equal(defaults.hours, 24);
	assert.equal(defaults.top, 100);

	const numericStrings = buildSpec({ logNames: ["System"], hours: "12", top: "30" });
	assert.equal(numericStrings.hours, 12, "数字字符串按整数接受");
	assert.equal(numericStrings.top, 30);
});

test("buildSpec：level 只接受 warn / error", () => {
	assert.equal(buildSpec({ logNames: ["System"], level: "warn" }).level, "warn");
	assert.equal(buildSpec({ logNames: ["System"], level: "error" }).level, "error");
	assert.throws(() => buildSpec({ logNames: ["System"], level: "info" }), /非法 level/);
});

test("buildSpec：通道名白名单拒绝注入字符", () => {
	assert.throws(() => buildSpec({ logNames: [] }), /logNames 必须是非空数组/);
	assert.throws(() => buildSpec({ logNames: "System" }), /logNames 必须是非空数组/);
	assert.throws(() => buildSpec({ logNames: [1] }), /通道名必须是字符串/);
	for (const bad of ["System'; calc", 'System"', "System;rm", "$(calc)", "System\nnext", "-System"]) {
		assert.throws(() => buildSpec({ logNames: [bad] }), /非法通道名/, `应拒绝 ${JSON.stringify(bad)}`);
	}
	for (const good of ["System", "Application", "Microsoft-Windows-PowerShell/Operational", "Setup"]) {
		assert.equal(buildSpec({ logNames: [good] }).logNames[0], good, `应接受 ${good}`);
	}
});

test("buildSpec：事件 ID 只接受 0-65535 的整数", () => {
	assert.deepEqual(buildSpec({ logNames: ["System"], ids: [41, "6008", 41] }).ids, [41, 6008], "去重且字符串转整数");
	assert.deepEqual(buildSpec({ logNames: ["System"], ids: [0] }).ids, [0], "0 是合法 ID");
	for (const bad of [-1, 65536, 1.5, "abc", null]) {
		assert.throws(() => buildSpec({ logNames: ["System"], ids: [bad] }), /非法事件 ID/, `应拒绝 ${String(bad)}`);
	}
});

test("buildSpec：提供程序精确名拒绝通配符", () => {
	const spec = buildSpec({ logNames: ["System"], providers: ["Service Control Manager", "Service Control Manager"] });
	assert.deepEqual(spec.providers, ["Service Control Manager"]);
	assert.throws(() => buildSpec({ logNames: ["System"], providers: ["Microsoft-Windows-*"] }), /非法提供程序名/);
	assert.throws(() => buildSpec({ logNames: ["System"], providers: ["a'b"] }), /非法提供程序名/);
});

test("buildSpec：消息子串与 provider 正则的长度与语法校验", () => {
	assert.equal(buildSpec({ logNames: ["System"], msgLike: "超时" }).msgLike, "超时");
	assert.throws(() => buildSpec({ logNames: ["System"], msgLike: "" }), /非法消息过滤词/);
	assert.throws(() => buildSpec({ logNames: ["System"], msgLike: "x".repeat(201) }), /非法消息过滤词/);
	assert.equal(buildSpec({ logNames: ["System"], providerRe: "^Microsoft-" }).providerRe, "^Microsoft-");
	assert.throws(() => buildSpec({ logNames: ["System"], providerRe: "[" }), /非法 provider 正则/);
});

test("buildEventQueryCmd：模型输入只以 base64 数据进入命令串", () => {
	const cmd = buildEventQueryCmd(buildSpec({ logNames: ["System"], msgLike: "$(calc); rm -rf" }));
	assert.match(cmd, /\$top = 100/);
	assert.ok(cmd.includes(base64("System")), "通道名经 psString 编码为 base64");
	assert.ok(cmd.includes(base64("$(calc); rm -rf")), "消息子串经 psString 编码为 base64");
	assert.ok(!cmd.includes("$(calc)"), "原文不得出现在命令串里");
	assert.ok(!cmd.includes("'System'"), "通道名不得以明文引号形式出现");
});

test("buildEventQueryCmd：级别与 ID 下推映射", () => {
	const warn = buildEventQueryCmd(buildSpec({ logNames: ["System"], level: "warn", ids: [41, 6008] }));
	assert.ok(warn.includes("Level = @(1,2,3)"), "warn = Warning 及更严重");
	assert.ok(warn.includes("Id = @(41,6008)"), "ID 白名单整体下推");

	const err = buildEventQueryCmd(buildSpec({ logNames: ["System"], level: "error" }));
	assert.ok(err.includes("Level = @(1,2)"), "error = Error 及更严重");

	const plain = buildEventQueryCmd(buildSpec({ logNames: ["System"] }));
	assert.ok(!plain.includes("Level = @("), "未指定级别时不下推 Level");
});

test("buildEventQueryCmd：多组 OR 与后置过滤一致性", () => {
	const a = buildSpec({ logNames: ["System"], ids: [41] });
	const b = buildSpec({ logNames: ["System"], providers: ["Microsoft-Windows-WHEA-Logger"] });
	const cmd = buildEventQueryCmd([a, b]);
	assert.equal(cmd.match(/LogName = @\(/g)?.length, 2, "两组各自下推");
	assert.ok(cmd.includes("ProviderName = @("), "提供程序组下推 ProviderName");

	assert.throws(() => buildEventQueryCmd([]), /至少需要一个查询组/);
	const filtered = buildSpec({ logNames: ["System"], msgLike: "x" });
	assert.throws(() => buildEventQueryCmd([a, filtered]), /多组查询必须使用相同的 msgLike\/providerRe 后置过滤/);
});

test("truncateBrief：折叠空白、截断与幂等", () => {
	assert.equal(truncateBrief("  磁盘   \n 超时\t错误 "), "磁盘 超时 错误");
	assert.equal(truncateBrief(""), null);
	assert.equal(truncateBrief("   \n\t "), null);
	assert.equal(truncateBrief(undefined), null);
	assert.equal(truncateBrief(42), null);

	const long = "错".repeat(300);
	const cut = truncateBrief(long);
	assert.equal(cut?.length, 201, "200 字符 + 省略号");
	assert.ok(cut?.endsWith("…"));
	assert.equal(truncateBrief(cut), cut, "幂等");

	assert.equal(truncateBrief("abcdef", 3), "abc…", "max 可覆盖");
});

test("levelName：级别数字映射为固定英文", () => {
	assert.equal(levelName(1), "Critical");
	assert.equal(levelName(2), "Error");
	assert.equal(levelName(3), "Warning");
	assert.equal(levelName(4), "Information");
	assert.equal(levelName(99), "Level99");
	assert.equal(levelName(undefined), "Levelundefined");
});
