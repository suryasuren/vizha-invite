function unsafe(request, pool, element) {
  // ruleid: no-disabled-tls-verification
  const badTls = { rejectUnauthorized: false };
  // ruleid: no-dynamic-code-execution
  eval("untrusted()");
  const value = request.headers.get("value");
  // ruleid: request-data-in-sql
  pool.query("SELECT * FROM users WHERE id='" + value + "'");
  // ok: request-data-in-sql
  pool.query("SELECT * FROM users WHERE id=$1", [value]);
  // ruleid: url-data-in-html
  element.innerHTML = location.hash;
  // ok: url-data-in-html
  element.textContent = location.hash;
  // ruleid: request-data-in-shell
  exec(value);
  return badTls;
}
