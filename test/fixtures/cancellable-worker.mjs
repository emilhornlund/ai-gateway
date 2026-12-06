import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
process.once("message", (job) => {
  const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
    stdio: "ignore",
  });
  writeFileSync(
    job.prompt,
    JSON.stringify({ pid: child.pid, scratch: process.cwd() }),
  );
  setInterval(() => {}, 1000);
});
