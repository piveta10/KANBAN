import { bootstrapTestDatabase } from "../lib/bootstrap";

async function main(): Promise<void> {
  await bootstrapTestDatabase();
  console.log("Unidades de teste e bootstrap do primeiro Admin concluídos.");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
