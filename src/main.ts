import * as fs from "node:fs/promises";
import { buildAccessLogChain } from "./chain/chains/AccessLogChain";
import { buildTransactionChain } from "./chain/chains/TransactionChain";
import { buildSystemErrorChain } from "./chain/chains/SystemErrorChain";
import { ProcessingMediator } from "./mediator/ProcessingMediator";
import { AccessLogWriter } from "./mediator/writers/AccessLogWriter";
import { TransactionWriter } from "./mediator/writers/TransactionWriter";
import { ErrorLogWriter } from "./mediator/writers/ErrorLogWriter";
import { RejectedWriter } from "./mediator/writers/RejectedWriter";
import { DataRecord, RecordType } from "./models/DataRecord";

const handlerMap = {
  access_log: buildAccessLogChain,
  transaction: buildTransactionChain,
  system_error: buildSystemErrorChain,
};

function isRecordType(value: unknown): value is RecordType {
  return (
    value === "access_log" ||
    value === "transaction" ||
    value === "system_error"
  );
}

async function main(): Promise<void> {
  const inputPath = process.argv[2] ?? "src/data/records.json";
  const outputDir = process.argv[3] ?? "output";

  const content = await fs.readFile(inputPath, "utf8");
  const records: unknown = JSON.parse(content);

  if (!Array.isArray(records)) {
    throw new Error("Input JSON must contain an array of records");
  }

  const mediator = new ProcessingMediator(
    new AccessLogWriter(outputDir),
    new TransactionWriter(outputDir),
    new ErrorLogWriter(outputDir),
    new RejectedWriter(outputDir)
  );

  let successful = 0;
  let rejected = 0;

  for (const original of records) {
    try {
      if (
        typeof original !== "object" ||
        original === null ||
        Array.isArray(original)
      ) {
        throw new Error("Record must be an object");
      }

      const type = (original as { type?: unknown }).type;

      if (!isRecordType(type)) {
        throw new Error("Missing or unsupported record type");
      }

      const handler = handlerMap[type]();
      const processed = handler.handle(original as DataRecord);

      mediator.onSuccess(processed);
      successful++;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);

      mediator.onRejected(original, message);
      rejected++;
    }
  }

  await mediator.finalize();

  console.log(`[INFO] Завантажено записів: ${records.length}`);
  console.log(`[INFO] Успішно оброблено: ${successful}`);
  console.log(`[WARN] Відхилено з помилками: ${rejected}`);
  console.log(`[INFO] Звіт збережено у директорії ${outputDir}/`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[ERROR] ${message}`);
  process.exitCode = 1;
});
