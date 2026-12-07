// Copy to the clipboard; if the browser refuses (no focus, no permission, plain http),
// show the text in a prompt so it can be copied by hand. Returns true if it was copied.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    window.prompt('Copy this:', text)
    return false
  }
}
