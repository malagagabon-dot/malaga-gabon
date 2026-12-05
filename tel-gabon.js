window.normaliserTelGabon = function (t) {
  let n = String(t || "").replace(/[^\d]/g, "");
  if (!n) return "";
  if (n.startsWith("00")) n = n.slice(2);
  if (n.startsWith("241")) return n;
  if (n.startsWith("0")) return "241" + n.replace(/^0+/, "");
  if (n.length <= 8) return "241" + n;
  return n;
};
