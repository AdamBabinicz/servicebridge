export type Language = 'en' | 'pl'

type Copy = {
  languageName: string
  categories: { carpet: string; upholstery: string }
  briefIntro: (request: string) => string
  noRate: string
  assumedNote: (category: string) => string
  missingRate: (business: string, category: string) => string
  verifyNote: string
  clientRendered: string
  totalLabel: string
  inquirySubject: string
  inquiryHello: (business: string) => string
  inquiryIntro: string
  inquiryQuoted: (url: string) => string
  inquiryNoRates: string
  inquiryEstimate: string
  inquiryClose: string
  inquiryNote: string
  inquiryThanks: string
}

export const COPY: Record<Language, Copy> = {
  en: {
    languageName: 'English',
    categories: { carpet: 'carpet cleaning', upholstery: 'upholstery cleaning' },
    briefIntro: (request) => `Comparison for: ${request}`,
    noRate: 'no matching rate on the page',
    assumedNote: (category) =>
      `The unit for ${category} is not stated on the page; the quote assumes per m². Change the basis on the quote card if the business charges differently.`,
    missingRate: (business, category) => `${business} shows no ${category} rate.`,
    verifyNote: 'Rates come from the public page. Confirm them with the business before booking.',
    clientRendered: 'The page is client-rendered; rates come from its structured data.',
    totalLabel: 'Total',
    inquirySubject: 'Price enquiry via ServiceBridge',
    inquiryHello: (business) => `Hello ${business},`,
    inquiryIntro: 'I would like a price estimate for the following:',
    inquiryQuoted: (url) => `Your published prices (${url}):`,
    inquiryNoRates: 'I could not find matching rates on your page.',
    inquiryEstimate: 'Estimated total',
    inquiryClose: 'Could you confirm the final price and your earliest availability?',
    inquiryNote: 'Additional context:',
    inquiryThanks: 'Thank you.',
  },
  pl: {
    languageName: 'polski',
    categories: { carpet: 'pranie dywanów', upholstery: 'pranie tapicerki' },
    briefIntro: (request) => `Porównanie dla: ${request}`,
    noRate: 'brak pasującej stawki na stronie',
    assumedNote: (category) =>
      `Jednostka dla usługi „${category}” nie jest podana na stronie; wycena zakłada rozliczenie za m². Zmień podstawę w karcie wyceny, jeśli firma liczy inaczej.`,
    missingRate: (business, category) => `${business} nie podaje stawki: ${category}.`,
    verifyNote: 'Stawki pochodzą z publicznej strony. Potwierdź je z firmą przed rezerwacją.',
    clientRendered: 'Strona jest renderowana po stronie klienta; stawki pochodzą z danych strukturalnych.',
    totalLabel: 'Suma',
    inquirySubject: 'Zapytanie o wycenę przez ServiceBridge',
    inquiryHello: (business) => `Dzień dobry ${business},`,
    inquiryIntro: 'Proszę o szacunkową wycenę dla następującego zakresu:',
    inquiryQuoted: (url) => `Opublikowane ceny (${url}):`,
    inquiryNoRates: 'Nie znalazłem pasujących stawek na Państwa stronie.',
    inquiryEstimate: 'Szacunkowa suma',
    inquiryClose: 'Czy mogą Państwo potwierdzić ostateczną cenę i najbliższy termin?',
    inquiryNote: 'Dodatkowe informacje:',
    inquiryThanks: 'Z góry dziękuję.',
  },
}
