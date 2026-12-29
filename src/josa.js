/** 받침이 있으면 첫 번째, 없으면 두 번째 조사를 붙인다. josa('용', '을', '를') → '용을' */
export function josa(word, withFinal, withoutFinal) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return word + (code >= 0 && code < 11172 && code % 28 ? withFinal : withoutFinal)
}
