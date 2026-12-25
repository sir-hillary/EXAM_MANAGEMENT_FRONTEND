export function invitationLink(item) {
  return window.location.origin + (item.kind === "activate" ? "/activate-teacher#" + item.token : "/login");
}
export function whatsappLink(item) {
  const message =
    item.kind === "activate"
      ? "Activate your school teacher account within 30 minutes. Ask your administrator for the code separately. "
      : "Sign in to your school account. ";
  const recipient = /^[+][1-9][0-9]{7,14}$/.test(item.whatsapp_number) ? item.whatsapp_number.slice(1) : "";
  return "https://wa.me/" + recipient + "?text=" + encodeURIComponent(message + invitationLink(item));
}
