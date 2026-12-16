/** createRequire is called while the card module loads. The card itself is not drawn in the extension. */
export function createRequire(_from?: string): (id: string) => never {
  return (id: string) => {
    throw new Error(`the extension does not load node modules (${id})`);
  };
}
