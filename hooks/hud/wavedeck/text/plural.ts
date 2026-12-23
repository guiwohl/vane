/** A noun's form for a number, by the language's own rule (CLDR): English has one and other, Ukrainian one, few, many and
 * other, Chinese other alone. A form a language leaves out falls back to `other`. */
export type Forms = { one?: string; few?: string; many?: string; other: string }

export const pluralFor = (language: string) => {
  const rules = new Intl.PluralRules(language)
  return (amount: number, forms: Forms) => forms[rules.select(amount) as keyof Forms] ?? forms.other
}
