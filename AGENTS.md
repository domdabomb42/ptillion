未经用户明确批准，禁止开启 subagent。
保留私有运维信息，不得发布凭证或玩家数据。
运行 npm test、npm run build 和针对游戏流程的浏览器验收后再部署。
题库由 src/bank 生成：不得手改 src/ParkTudorQuestions.mjs 或 src/bank/base，改动只写入 overlays 或 packs，详见 src/bank/README.md。
改动题库后依次运行 npm run bank:build、npm run bank:check、npm run bank:build -- --promote、npm run bank:check -- --live，全部通过后再提交。
不得提交或上线学生姓名：src/bank/exclude.json 必须保留 pt-rosters.json，promote 前运行 node src/bank/tools/sanity-sweep.mjs --strict。
