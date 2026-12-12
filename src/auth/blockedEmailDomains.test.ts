import { describe, expect, it } from "vitest";
import { blockedEmailDomain } from "./blockedEmailDomains";

describe("blockedEmailDomain", () => {
  it.each(["exemplo.com", "EXAMPLE.com", "mail.exemplo.com.br", "teste.com"])("blocks the example domain %s", (domain) => {
    expect(blockedEmailDomain(domain)).toBe("Informe um e-mail válido.");
  });
  it.each(["mailinator.com", "yopmail.fr", "inbox.10minutemail.com", "grr.la"])("blocks the disposable domain %s", (domain) => {
    expect(blockedEmailDomain(domain)).toContain("temporários");
  });
  it.each(["gmail.com", "ufu.br", "outlook.com.br", "exemplos.com", "notexample.com", "email.com"])("accepts %s", (domain) => {
    expect(blockedEmailDomain(domain)).toBeNull();
  });
});
