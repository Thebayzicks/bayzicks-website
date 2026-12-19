// Opens the thank-you pop-up (src/components/ThankYou.astro) after someone asks for the kit.
export function showThanks(email: string) {
  const popup = document.querySelector<HTMLDialogElement>('#thank-you');
  if (!popup?.showModal) return; // very old browsers still get the message under the form
  popup.querySelector('#thank-you-email')!.textContent = email;
  popup.querySelector<HTMLElement>('#open-gmail')!.hidden = !/@(gmail|googlemail)\.com$/i.test(email);
  popup.showModal();
}
