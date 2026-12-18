# 효도카드

키오스크·무인 기계·휴대폰 사용법을 큰 글씨 카드와 연습 화면으로 알려 주는 사이트예요.

- 주소: https://chooahhyunn.github.io
- 이 저장소의 파일은 Claude가 디자인 시안에서 자동으로 만들어요. 파일을 직접 고치기보다 Claude에게 "○○ 고쳐 줘"라고 요청하세요.

## 자주 하는 일
- **기부 영수증 올리기**: 개인정보(계좌번호·주소·전화번호)를 가린 영수증 사진을 Claude에게 보내고 "영수증 올려 줘"라고 해요. 사진은 `receipts/` 폴더에 들어가요.
- **새 카드·체험 추가**: Claude에게 만들고 싶은 카드를 말해요.
- 저장소에 올라가면 1~2분 뒤 사이트에 반영돼요.

## 파일 구성
- `index.html` 홈, `cards.html` 카드 목록, `practices.html` 체험 목록, `receipts.html` 기부 영수증
- `card-*.html` 사용법 카드, `kiosk-*.html` 연습 화면
- `hd-runtime.js` 화면을 그려 주는 작은 엔진
- `about.html` 소개, `privacy.html` 개인정보처리방침, `404.html` 없는 페이지 안내
