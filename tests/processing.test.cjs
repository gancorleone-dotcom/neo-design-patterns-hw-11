const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const { AbstractHandler } = require("../dist/chain/AbstractHandler");
const { buildAccessLogChain } = require("../dist/chain/chains/AccessLogChain");
const { buildTransactionChain } = require("../dist/chain/chains/TransactionChain");
const { buildSystemErrorChain } = require("../dist/chain/chains/SystemErrorChain");
const { ProcessingMediator } = require("../dist/mediator/ProcessingMediator");
const { AccessLogWriter } = require("../dist/mediator/writers/AccessLogWriter");
const { TransactionWriter } = require("../dist/mediator/writers/TransactionWriter");
const { ErrorLogWriter } = require("../dist/mediator/writers/ErrorLogWriter");
const { RejectedWriter } = require("../dist/mediator/writers/RejectedWriter");

const timestamp = "2025-05-01T12:00:00Z";
const isoTimestamp = "2025-05-01T12:00:00.000Z";
const access = {
  type: "access_log", timestamp, userId: "user-1", ip: "192.168.0.1",
};
const transaction = {
  type: "transaction", timestamp, amount: "1400.50", currency: " usd ",
};
const systemError = {
  type: "system_error", timestamp, level: "warning", message: " Помилка ",
};

async function temporaryDirectory(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "hw11-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

const parseLines = (content) =>
  content.trim() === "" ? [] : content.trimEnd().split("\n").map(JSON.parse);

test("access_log: нормалізація дати та перевірка userId і IPv4", () => {
  const chain = buildAccessLogChain();
  const original = structuredClone(access);

  assert.deepStrictEqual(chain.handle(access), {
    ...access, timestamp: isoTimestamp,
  });
  assert.deepStrictEqual(access, original);

  for (const userId of ["", "  ", null, 123, undefined]) {
    assert.throws(() => chain.handle({ ...access, userId }), /userId/);
  }
  for (const ip of ["256.1.1.1", "1.2.3", "::1", null, undefined]) {
    assert.throws(() => chain.handle({ ...access, ip }), /IPv4/);
  }
  for (const value of ["", "not-a-date", null, undefined]) {
    assert.throws(() => chain.handle({ ...access, timestamp: value }), /timestamp/);
  }
});

test("transaction: числова сума, нормалізація валюти та відхилення помилок", () => {
  const chain = buildTransactionChain();

  assert.deepStrictEqual(chain.handle(transaction), {
    ...transaction, timestamp: isoTimestamp, amount: 1400.5, currency: "USD",
  });
  assert.equal(transaction.amount, "1400.50");
  assert.equal(transaction.currency, " usd ");

  for (const amount of [0, -100, "0", "-100"]) {
    assert.equal(chain.handle({ ...transaction, amount }).amount, Number(amount));
  }
  for (const amount of ["", "  ", "12oops", null, true, undefined, Infinity, NaN]) {
    assert.throws(() => chain.handle({ ...transaction, amount }), /amount/);
  }
  for (const currency of ["", "US", "US12", null, undefined]) {
    assert.throws(() => chain.handle({ ...transaction, currency }), /currency/);
  }
});

test("system_error: рівні, пробіли та обмеження до 255 Unicode-символів", () => {
  const chain = buildSystemErrorChain();

  for (const level of ["info", "warning", "critical"]) {
    assert.equal(chain.handle({ ...systemError, level }).message, "Помилка");
  }

  const result = chain.handle({ ...systemError, message: "  " + "😀".repeat(300) + "  " });
  assert.equal(Array.from(result.message).length, 255);
  assert.equal(result.message, "😀".repeat(255));
  assert.equal(systemError.message, " Помилка ");

  assert.throws(() => chain.handle({ ...systemError, level: "fatal" }), /level/);
  for (const message of ["", " \n ", null, 123, undefined]) {
    assert.throws(() => chain.handle({ ...systemError, message }), /message/);
  }
});

test("ланцюжок передає перетворені дані й зупиняється на першій помилці", () => {
  const calls = [];
  class Stage extends AbstractHandler {
    constructor(name, fail = false) {
      super();
      this.name = name;
      this.fail = fail;
    }
    process(record) {
      calls.push(this.name);
      if (this.fail) throw new Error("stop");
      return { ...record, userId: record.userId + this.name };
    }
  }

  const first = new Stage("A");
  first.setNext(new Stage("B")).setNext(new Stage("C"));
  assert.equal(first.handle(access).userId, "user-1ABC");
  assert.deepStrictEqual(calls, ["A", "B", "C"]);

  calls.length = 0;
  const failing = new Stage("A");
  failing.setNext(new Stage("B", true)).setNext(new Stage("C"));
  assert.throws(() => failing.handle(access), /stop/);
  assert.deepStrictEqual(calls, ["A", "B"]);
});

test("посередник зберігає чотири формати лише під час finalize", async (t) => {
  const directory = await temporaryDirectory(t);
  const output = path.join(directory, "output");
  const mediator = new ProcessingMediator(
    new AccessLogWriter(output),
    new TransactionWriter(output),
    new ErrorLogWriter(output),
    new RejectedWriter(output)
  );

  mediator.onSuccess(buildAccessLogChain().handle(access));
  mediator.onSuccess(buildTransactionChain().handle(transaction));
  mediator.onSuccess(buildSystemErrorChain().handle(systemError));
  const rejected = { type: "transaction", amount: "bad" };
  mediator.onRejected(rejected, "Invalid amount");

  await assert.rejects(fs.stat(output), { code: "ENOENT" });
  await mediator.finalize();

  assert.deepStrictEqual(JSON.parse(await fs.readFile(path.join(output, "access_logs.json"), "utf8")), [
    { timestamp: isoTimestamp, userId: "user-1", ip: "192.168.0.1" },
  ]);
  assert.equal(
    await fs.readFile(path.join(output, "transactions.csv"), "utf8"),
    `timestamp,amount,currency\r\n${isoTimestamp},1400.5,USD\r\n`
  );
  assert.deepStrictEqual(parseLines(await fs.readFile(path.join(output, "errors.jsonl"), "utf8")), [
    { timestamp: isoTimestamp, level: "warning", message: "Помилка" },
  ]);
  assert.deepStrictEqual(parseLines(await fs.readFile(path.join(output, "rejected.jsonl"), "utf8")), [
    { record: rejected, error: "Invalid amount" },
  ]);
});

test("CLI обробляє помилкові записи, повторний запуск і порожній масив", async (t) => {
  const directory = await temporaryDirectory(t);
  const input = path.join(directory, "records.json");
  const output = path.join(directory, "output");
  const entry = path.resolve("dist/main.js");
  const invalid = [null, 42, {}, { type: "toString" }, { ...access, ip: "bad" }];

  await fs.writeFile(input, JSON.stringify([access, ...invalid, transaction, systemError]));

  const run = () => spawnSync(process.execPath, [entry, input, output], {
    encoding: "utf8", timeout: 10000,
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Завантажено записів: 8/);
    assert.match(result.stdout, /Успішно оброблено: 3/);
    assert.match(result.stdout, /Відхилено з помилками: 5/);
    const rejected = parseLines(await fs.readFile(path.join(output, "rejected.jsonl"), "utf8"));
    assert.deepStrictEqual(rejected.map((item) => item.record), invalid);
    assert.ok(rejected.every((item) => typeof item.error === "string" && item.error.length > 0));
    assert.equal(parseLines(await fs.readFile(path.join(output, "errors.jsonl"), "utf8")).length, 1);
  }

  await fs.writeFile(input, "[]");
  assert.equal(run().status, 0);
  assert.deepStrictEqual(JSON.parse(await fs.readFile(path.join(output, "access_logs.json"), "utf8")), []);
  assert.equal(await fs.readFile(path.join(output, "transactions.csv"), "utf8"), "timestamp,amount,currency\r\n");
  assert.equal(await fs.readFile(path.join(output, "errors.jsonl"), "utf8"), "");
  assert.equal(await fs.readFile(path.join(output, "rejected.jsonl"), "utf8"), "");

  for (const content of ["{}", "{broken"]) {
    await fs.writeFile(input, content);
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /\[ERROR\]/);
    assert.doesNotMatch(result.stdout, /Звіт збережено/);
  }
});
