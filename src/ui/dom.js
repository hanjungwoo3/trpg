/**
 * 요소를 만든다. 글은 항상 텍스트 노드로 들어가므로 HTML로 해석되지 않는다.
 * role과 aria-*는 속성으로, 나머지는 DOM 프로퍼티로 넣는다.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'role' || key.startsWith('aria-')) node.setAttribute(key, value)
    else node[key] = value
  }
  node.append(...children)
  return node
}
