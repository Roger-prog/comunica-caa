// Addresses that never belong to a real person who will confirm the account.
// Subdomains are blocked too: "mail.example.com" matches "example.com".

/** Placeholder domains people type when they do not want to give an address. */
const EXAMPLE_DOMAINS = [
  "example.com", "example.org", "example.net", "example.com.br",
  "exemplo.com", "exemplo.com.br", "exemplo.org", "exemplo.net",
  "teste.com", "teste.com.br", "test.com", "testes.com",
  "dominio.com", "dominio.com.br", "seudominio.com", "seudominio.com.br",
  "seuemail.com", "seuemail.com.br",
];

/** Disposable inboxes that anyone can read and that expire after minutes. */
const DISPOSABLE_DOMAINS = [
  "mailinator.com", "mailinator.net", "mailinator.org",
  "10minutemail.com", "10minutemail.net", "20minutemail.com",
  "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamail.biz",
  "guerrillamail.de", "guerrillamailblock.com", "sharklasers.com", "grr.la", "pokemail.net", "spam4.me",
  "yopmail.com", "yopmail.fr", "yopmail.net",
  "temp-mail.org", "temp-mail.io", "tempmail.com", "tempmailo.com", "tempmail.net",
  "tempail.com", "tempinbox.com", "tempr.email", "mytemp.email",
  "throwawaymail.com", "trashmail.com", "trashmail.de", "trashmail.net",
  "getnada.com", "nada.email", "maildrop.cc", "dispostable.com", "fakeinbox.com",
  "mintemail.com", "mohmal.com", "emailondeck.com", "mailnesia.com", "discard.email",
  "burnermail.io", "moakt.com", "emailfake.com", "1secmail.com", "1secmail.net", "1secmail.org",
  "inboxkitten.com", "mail.tm", "mailpoof.com", "minuteinbox.com", "mailcatch.com",
  "spamgourmet.com", "tmpmail.org", "tmpmail.net", "emailtemporario.com.br",
];

const EXAMPLE = new Set(EXAMPLE_DOMAINS);
const DISPOSABLE = new Set(DISPOSABLE_DOMAINS);

function listed(domain: string, list: Set<string>) {
  const parts = domain.toLowerCase().replace(/\.$/, "").split(".");
  for (let index = 0; index < parts.length - 1; index++)
    if (list.has(parts.slice(index).join("."))) return true;
  return false;
}

/** Returns the message for a blocked domain, or null when it may be used. */
export function blockedEmailDomain(domain: string): string | null {
  if (listed(domain, EXAMPLE))
    return "Este é um endereço de exemplo. Informe o seu e-mail de verdade.";
  if (listed(domain, DISPOSABLE))
    return "E-mails temporários não são aceitos. Use um e-mail que você continue acessando.";
  return null;
}
