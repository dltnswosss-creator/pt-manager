// 회원 이름은 "님" 없이 저장한다. 화면·리포트·노션에서 "OOO님"으로 붙여 쓰기 때문에, 이름에 님이 들어가면 "OOO님님"이 된다.
export function cleanClientName(name: string): string {
  return name.trim().replace(/\s*님\s*$/, "").trim() || name.trim();
}
