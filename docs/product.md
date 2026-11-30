# 제품 범위와 시나리오

OrbitCRM 마케터가 AI 답변에서 자사 언급이 줄어든 주제를 고르고, 인용 근거를 검토해 손볼 페이지와 작업을 결정하는 단일 고객사용 도구다. 제품 화면의 기준은 [Figma 데스크톱](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=103-2)이다.

## 자율 기능과 성공 기준

리드 관리의 Perplexity 언급률이 5/5에서 0/5로 내려갔다는 집계만으로는 어떤 내용을 수정할지 결정하기 어렵다. 각 추천에 질문·채널·전후 답변·선택 인용과 기대 결과물을 묶어 보여주면 마케터가 근거에 맞는 작업을 고르고, 작업명을 바꾼 뒤에도 선택 이유를 설명할 수 있다는 가설을 세웠다.

성공 기준은 세 추천이 각자의 질문과 결과물을 열고, 둘째 추천으로 만든 작업에서 이름·상태 변경과 재시작 후에도 Q068의 두 응답·두 인용·체크리스트를 복원하는 것이다. 제공 데이터로 이 동작을 검증한다. 실제 마케터의 작업 채택률과 검색 가시성 개선 효과는 후속 사용자 검증 대상이다. [질문별 근거](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=151-3854) · [추천안 비교](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-291)

## 탐색 동작

1. **첫 회차의 탐색 범위.** 주제 탐색에서 첫 수집 회차를 선택하면 현재 채널 기준으로 15개 주제의 당시 언급 수와 유효 응답 수를 표시한다. 주제 상세에서 진입하면 선택한 주제와 채널을 유지한다. 기준 회차가 없으므로 변화율은 표시하지 않는다. 뒤로 가기와 비교 화면 복귀 시 진입 당시의 주제·채널·비교 범위를 복원한다. [Gemini 첫 회차 목록](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=205-1630) · [첫 수집 상세](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-385)
2. **회차별 수집 실패.** 수집 회차에서 실패 목록을 열면 9월 15일에는 OBS0187·OBS0296 두 건, 10월 6일에는 OBS0305·OBS0311·OBS0317 세 건을 표시한다. 전체 회차는 다섯 건이다. 실패 상세에서 돌아오면 회차와 실패 필터가 유지된다. [9월 실패 2건](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=205-1349) · [10월 실패 3건](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=205-1388) · [전체 실패 목록](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=108-663)
3. **채택한 추천의 근거 복원.** 세 추천에서 Q066·Q068·Q070 각각의 Perplexity 전후 응답, 양쪽의 해당 인용, 고유한 결과물을 확인한다. 두 번째 추천을 등록하고 작업명을 바꾼 후 작업 상세를 다시 열면 Q068의 OBS0405 → OBS0408, C00975 → C00983, 처음 제시한 설정 체크리스트가 복원되어야 한다. [추천 비교](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-291) · [작업 상세](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=107-627)

## 후속 개발

- 추적 브랜드·주제·질문의 추가·편집·보관과 고객별 접근 제어.
- 실제 수집기와 모델 연결, 추가 회차에서 적용 후 재측정.
- 마케터를 대상으로 추천 채택과 작업 완료까지 걸리는 시간 평가.

실제 앱과 프로토타입 각각의 검수 결과는 [검증 기록](verification.md)에서 확인한다.
