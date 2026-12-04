import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("autoriza o script exato do guia sem liberar o domínio do widget na aplicação Vercel", () => {
  const html = readFileSync("public/vlibras.html", "utf8").replaceAll("\r\n", "\n");
  const script = html.split("<script>")[1].split("</script>")[0];
  const hash = "'sha256-" + createHash("sha256").update(script).digest("base64") + "'";
  const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
  const guide = headers.find((rule: { source: string }) => rule.source === "/vlibras.html");
  expect(JSON.stringify(guide)).toContain(hash);
  expect(JSON.stringify(guide)).not.toContain("unsafe-eval");
  expect(JSON.stringify(headers.filter((rule: unknown) => rule !== guide))).not.toContain("vlibras.gov.br");
  expect(readFileSync("netlify.toml", "utf8")).toContain(hash);
});
