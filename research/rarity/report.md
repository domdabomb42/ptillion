# How rare is each answer

This report explains how every answer in the staged question bank got its tier, and lists the results you may want to look at. It is written by `research/rarity/scripts/set-tiers.mjs`; the full numbers for every answer are in `research/rarity/report.json`.

## How tiers are set

Every answer gets one number, its final score, and the tier follows from that number alone. The script makes no exceptions for particular answers and has no second pass that corrects the first. The few tiers changed by hand afterwards are kept in a separate file and listed under "Hand corrections".

**1. The raters' score.** Three raters, one rating as a current student, one as the wider school community and one as a player with the timer running, each scored every answer from 1 (almost nobody would type this for this prompt) to 5 (what most students would type). If the answer was in your workbook, your tier is turned into a score (plankton 5, schooler 4, rare 2.5, deepcut 1.5, krillion 1) and counted as a fourth rater with the same weight as the others. The raters' score is the plain average of those three or four numbers. Your workbook tier is one voice among four: it pulls the result toward your ranking and no longer overrules the raters.

**2. Who the person is at the school.** The game is played by Upper School students, and the raters did not have the faculty directory open. A student in grade 9 to 12 sees an Upper School teacher every day and has probably never met a kindergarten teacher or the controller, so the raters' score of a faculty or staff member is moved by where that person works:

| Who | Change to the score |
| --- | --- |
| Upper School teacher | +0.6 |
| Leadership and counselling an Upper School student deals with | +0.4 |
| Varsity coach who is also faculty | +0.3 |
| Middle School | −0.6 |
| Lower School and Hilbert Early Education | −1 |
| Staff and administration, no student-facing Upper School role | −0.5 |
| No division stated, or an all-school role not named above | 0 |

The result is kept between 1 and 5 and is called the answer's own score. Where each person works comes from the titles in the school's faculty directory. All 199 people are listed in `src/bank/data/faculty-roles.json` with the words of the title the decision rests on. Nobody's division is guessed: "Teacher - Health and Wellness" or "Math Fellow" names no division, so those people are not moved. Someone with two roles gets the one nearest the Upper School: a Middle School science teacher who is the varsity softball head coach counts as a varsity coach. The leadership row is the Head of School, the director and assistant director of the Upper School, the Director of Athletics, the college counsellors, and the Upper School counsellor, psychologist, student support specialist and library assistant. The staff row is admissions, development, finance, facilities, technology, communications and similar offices; the school nurse and the Director of Equity and Inclusion are left unmoved.

Two limits apply. The step only touches answers that are people (the donor list is left alone, because a donor who shares a name with an employee is usually someone else), and only when the answer or one of its accepted spellings is the person's full name in the directory. And in a question that is about one division, that division's own people are not moved: in "Name a Park Tudor Upper School teacher" every answer is an Upper School teacher, so adding the same amount to all of them would only push the whole list toward plankton.

**3. The same thing in other questions.** A teacher, school, place or club that appears in several questions should not be common in one and unheard-of in the next. For every answer the script also works out the average of its own scores over every question it appears in. When it appears in three or more questions, the final score is three quarters its own score in this question and one quarter that overall average. In one or two questions, the final score is simply the own score. Two answers count as the same thing when they are the same kind of answer (person, school, place, and so on) and have the same name, or the name of one is an accepted alias of the other.

**4. From score to tier.** Final score 4.2 or more is plankton (10 points), 3.2 or more is schooler (30), 2.2 or more is rare (60), anything lower is deepcut (85). Three shape rules are then applied, always by moving the answers at the top of the list: a question with no plankton gets its highest-scoring answer promoted to plankton, a question with fewer than two plankton-or-schooler answers gets its next highest-scoring answer promoted to schooler, and a question with more plankton than the larger of 8 or 15% of its answers gets its lowest-scoring plankton demoted to schooler. Because only the top of the ordered list ever moves, an answer with a lower score never ends up with a more common tier than an answer with a higher score in the same question. The script checks this for every question and stops if it is ever false.

**5. The krillion (100 points).** One answer per question. It must come from the lowest-scoring quarter of the question (at least the three lowest; answers tied with the last of them are included), its own score must be 2.0 or less, its average over all its questions must be 2.5 or less (so a school or teacher who is well known elsewhere cannot be a krillion here), its name must have at least four characters, and in the donor question it must not be someone who is listed twice. Among the answers that pass, the one most raters named as their "gem" for the question wins; ties go to the lower final score, then to the answer that is not already a krillion in another question, then alphabetically. If no rater's gem passes, the lowest-scoring answer that passes is taken. Questions are handled in order of their id, and nothing may be the krillion of more than two questions.

An Upper School teacher is the last choice for the 100 points. If anyone else passes the tests, that answer is taken, whatever the gem votes say. People from the leadership and varsity-coach rows are passed over in the same way as long as someone from outside those rows passes. When every answer that passes is an Upper School teacher, the one with the lowest final score is the krillion.

**6. Questions that are not served.** A question is disabled when its best answer has a final score below 3.2, because then nobody has a common answer to give. It is also disabled when it has 10 or fewer answers and every one of them has an own score of 3 or more, because then every answer is well known and none can honestly be rare. A third group is disabled by a recorded decision and not by the scores: questions the three judges found not to be about Park Tudor, and faculty lists made up of Lower School or Middle School people only. Those decisions are explained in `research/pt-specific/decisions.md` and kept in `src/bank/data/disabled-questions.json`. A disabled question stays in its file and is listed in `src/bank/exclude.json` with its reason; the builder leaves it out and says so.

### Readings chosen where the method left room

- "Lowest quarter" is the number of answers divided by four, rounded up, and never fewer than three. Answers tied with the last one in that group are included, so the alphabet never decides who is a candidate.
- A question where no answer passes the krillion tests is served without a krillion. The live bank already has questions with none. Giving those questions a krillion would mean awarding 100 points for an answer that fails the tests above.
- The krillion counts as a deepcut for the "lower score never has a more common tier" check. It is chosen from the deepcut range by the raters' gem votes, so it is not always the single lowest-scoring answer.
- The overall average in step 3 uses every question that was rated, including the disabled ones, and is an average of own scores, so it already carries the division change of step 2.
- The krillion tests of step 5 (own score 2.0 or less, average 2.5 or less) use the own score after step 2. An Upper School teacher the raters scored 1.5 has an own score of 2.1 and cannot be a krillion.
- A coach whose title does not say "varsity" has no stated level. The step treats that role as unknown and does not apply the Lower School change to such a person (one case, a grade 5 teacher who coaches volleyball).
- A title that names two divisions counts as the one nearer the Upper School ("Lower School/Middle School Art" is Middle School; "Middle & Upper School Drama" is Upper School).
- A rated answer that a later overlay removed from the bank is ignored. An answer that was never rated still stops the script.
- "Closed set" is read as any question with 10 or fewer answers. The bank has no field that marks a list as complete.
- The 15% plankton cap is rounded down. "Id order" is plain text order of the question ids.
- Disabled questions do not get a krillion and do not use up an answer's two krillion slots.
- A difference from your workbook tier is counted on the five-step ladder plankton, schooler, rare, deepcut, krillion.

## Tier distribution

Served questions only. 217 questions and 4523 answers are served; 108 questions are disabled.

| Category | Questions | Answers | plankton | schooler | rare | deepcut | krillion |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Academics | 39 | 870 | 91 (10.5%) | 114 (13.1%) | 199 (22.9%) | 428 (49.2%) | 38 (4.4%) |
| Athletics | 61 | 939 | 113 (12.0%) | 175 (18.6%) | 204 (21.7%) | 386 (41.1%) | 61 (6.5%) |
| Campus & Student Life | 21 | 489 | 61 (12.5%) | 59 (12.1%) | 107 (21.9%) | 241 (49.3%) | 21 (4.3%) |
| Faculty & Staff | 20 | 273 | 43 (15.8%) | 68 (24.9%) | 49 (17.9%) | 95 (34.8%) | 18 (6.6%) |
| First Names | 24 | 455 | 67 (14.7%) | 60 (13.2%) | 47 (10.3%) | 257 (56.5%) | 24 (5.3%) |
| History & Legacy | 22 | 1051 | 34 (3.2%) | 35 (3.3%) | 58 (5.5%) | 902 (85.8%) | 22 (2.1%) |
| Last Names | 30 | 446 | 76 (17.0%) | 68 (15.2%) | 37 (8.3%) | 235 (52.7%) | 30 (6.7%) |
| **All** | 217 | 4523 | 485 (10.7%) | 579 (12.8%) | 701 (15.5%) | 2544 (56.2%) | 214 (4.7%) |

214 served questions have a krillion and 3 do not. 21 answers were moved by the shape rules of step 4 (listed at the end). 573 of the 3972 distinct people, schools, places and other things appear in three or more questions and were smoothed in step 3.

## What the division step changed

The same method was run twice, with step 2 and without it, and compared on the served questions. 199 people of the faculty directory are answers in served questions, 1171 times in all. 272 of those answers have a different tier because of the step. Tier counts are written plankton / schooler / rare / deepcut / krillion; "common" is the share that is plankton or schooler.

| Who | Change | People | Answers | Tiers without the step | Tiers with the step | Common without | Common with |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Upper School teacher | +0.6 | 42 | 279 | 72 / 136 / 60 / 11 / 0 | 119 / 124 / 32 / 4 / 0 | 74.6% | 87.1% |
| Leadership and counselling an Upper School student deals with | +0.4 | 10 | 72 | 33 / 23 / 14 / 2 / 0 | 46 / 18 / 8 / 0 / 0 | 77.8% | 88.9% |
| Varsity coach who is also faculty | +0.3 | 2 | 18 | 6 / 8 / 4 / 0 / 0 | 6 / 9 / 3 / 0 / 0 | 77.8% | 83.3% |
| Middle School | −0.6 | 24 | 132 | 1 / 11 / 50 / 66 / 4 | 0 / 3 / 18 / 104 / 7 | 9.1% | 2.3% |
| Lower School and Hilbert Early Education | −1 | 59 | 301 | 0 / 2 / 18 / 253 / 28 | 0 / 0 / 3 / 262 / 36 | 0.7% | 0.0% |
| Staff and administration, no student-facing Upper School role | −0.5 | 29 | 162 | 0 / 2 / 22 / 112 / 26 | 0 / 2 / 11 / 123 / 26 | 1.2% | 1.2% |
| No division stated, or an all-school role not named above | 0 | 33 | 207 | 25 / 37 / 51 / 82 / 12 | 25 / 37 / 51 / 90 / 4 | 30.0% | 30.0% |

### The 40 people whose tiers changed most

Ranked by the number of tier steps moved over all their served questions. "More common" and "Rarer" count the questions in which the person moved in that direction. Becoming a krillion or giving the krillion up counts as one step between deepcut and krillion, which is why a few people appear with the same tier counts on both sides: their 100-point answer moved from one question to another.

| Person | Title in the directory | Counted as | Questions | More common in | Rarer in | Tiers without the step | Tiers with the step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mary McGonagle | Director of Lower School | Lower School and Hilbert Early Education | 8 | 0 | 6 | 0 / 2 / 5 / 1 / 0 | 0 / 0 / 3 / 4 / 1 |
| Cassie Nelson Craig | Upper School Counselor | Leadership and counselling an Upper School student deals with | 7 | 6 | 0 | 0 / 5 / 2 / 0 / 0 | 4 / 3 / 0 / 0 / 0 |
| T.J. Gee | Teacher – Middle School History | Middle School | 7 | 0 | 6 | 1 / 1 / 4 / 1 / 0 | 0 / 1 / 1 / 5 / 0 |
| Kelin Mark | Director of Middle School | Middle School | 8 | 0 | 5 | 0 / 6 / 2 / 0 / 0 | 0 / 1 / 7 / 0 / 0 |
| Rebecca Belu-Henss | Teacher – Upper School Art | Upper School teacher | 8 | 5 | 0 | 1 / 1 / 5 / 1 / 0 | 1 / 6 / 0 / 1 / 0 |
| Marshay Allen | Middle School Counselor | Middle School | 6 | 0 | 5 | 0 / 0 / 5 / 1 / 0 | 0 / 0 / 0 / 6 / 0 |
| Shari Sutton | Senior Associate Director of College Counseling | Leadership and counselling an Upper School student deals with | 10 | 4 | 0 | 2 / 5 / 3 / 0 / 0 | 4 / 5 / 1 / 0 / 0 |
| Chris Cowie | Associate Director of College Counseling | Leadership and counselling an Upper School student deals with | 8 | 4 | 0 | 3 / 2 / 3 / 0 / 0 | 5 / 2 / 1 / 0 / 0 |
| Emily Hoff | Teacher – Upper School World Language | Upper School teacher | 8 | 4 | 0 | 1 / 6 / 1 / 0 / 0 | 5 / 2 / 1 / 0 / 0 |
| Jeff Edwards | Middle School Athletic Director, Wellness Building Coordinator | Middle School | 8 | 0 | 4 | 0 / 1 / 4 / 3 / 0 | 0 / 0 / 2 / 6 / 0 |
| Abby Diaz | Teacher - Middle School Spanish, Middle School Aftercare Manager | Middle School | 7 | 0 | 4 | 0 / 0 / 4 / 3 / 0 | 0 / 0 / 0 / 7 / 0 |
| Charlie Stewart | Teacher – Lower School Spanish | Lower School and Hilbert Early Education | 7 | 0 | 4 | 0 / 0 / 2 / 5 / 0 | 0 / 0 / 0 / 5 / 2 |
| Emma DePrez | Assistant Director of Communications, Upper School Yearbook Teacher | Upper School teacher | 7 | 4 | 0 | 0 / 2 / 2 / 3 / 0 | 1 / 2 / 3 / 1 / 0 |
| Laura Gellin | Teacher - Upper School English | Upper School teacher | 7 | 4 | 0 | 0 / 5 / 2 / 0 / 0 | 3 / 3 / 1 / 0 / 0 |
| Carrie Bragg | Human Resources Director | Staff and administration, no student-facing Upper School role | 6 | 2 | 2 | 0 / 0 / 0 / 4 / 2 | 0 / 0 / 0 / 4 / 2 |
| Madilyn Wincek | Teacher - Upper School Science | Upper School teacher | 6 | 4 | 0 | 0 / 1 / 4 / 1 / 0 | 0 / 5 / 0 / 1 / 0 |
| Barb Laughner | Help Desk Coordinator | Staff and administration, no student-facing Upper School role | 5 | 0 | 4 | 0 / 0 / 5 / 0 / 0 | 0 / 0 / 1 / 4 / 0 |
| Liz Odmark | Teacher - Middle School English | Middle School | 5 | 0 | 4 | 0 / 0 / 5 / 0 / 0 | 0 / 0 / 1 / 4 / 0 |
| Nisha Padhye | Teacher - Upper School Chemistry | Upper School teacher | 5 | 4 | 0 | 0 / 1 / 2 / 2 / 0 | 0 / 3 / 2 / 0 / 0 |
| Drew Bogan | Teacher - Middle School History/Humanities | Middle School | 4 | 0 | 4 | 0 / 0 / 4 / 0 / 0 | 0 / 0 / 0 / 4 / 0 |
| Courtney Whitehead | Director of Athletics | Leadership and counselling an Upper School student deals with | 11 | 3 | 0 | 8 / 2 / 1 / 0 / 0 | 10 / 1 / 0 / 0 / 0 |
| Jennifer Hufford | Adjunct Faculty - Piano | No division stated, or an all-school role not named above | 10 | 2 | 1 | 0 / 0 / 0 / 8 / 2 | 0 / 0 / 0 / 9 / 1 |
| Joseph Fumusa | Associate Director of College Counseling, Teacher - Upper School Social Studies | Upper School teacher | 10 | 3 | 0 | 5 / 4 / 1 / 0 / 0 | 8 / 1 / 1 / 0 / 0 |
| Bill Langley-Bostick | Teacher - Upper School Spanish | Upper School teacher | 9 | 3 | 0 | 2 / 4 / 3 / 0 / 0 | 4 / 3 / 2 / 0 / 0 |
| Emily Groves | Director of Enrollment Management | Staff and administration, no student-facing Upper School role | 8 | 2 | 1 | 0 / 0 / 0 / 6 / 2 | 0 / 0 / 0 / 7 / 1 |
| Ahrod Lloyd | Systems Support Specialist | Staff and administration, no student-facing Upper School role | 7 | 0 | 3 | 0 / 1 / 5 / 1 / 0 | 0 / 1 / 2 / 4 / 0 |
| Katy Gentry McCord | Lower School Instructional Assistant | Lower School and Hilbert Early Education | 7 | 2 | 1 | 0 / 0 / 0 / 5 / 2 | 0 / 0 / 0 / 6 / 1 |
| Nathan Uhl | Upper School Music Teacher, Private Piano Instructor | Upper School teacher | 7 | 3 | 0 | 2 / 3 / 2 / 0 / 0 | 4 / 2 / 1 / 0 / 0 |
| Scott McDougall | Teacher - Upper School Science | Upper School teacher | 7 | 3 | 0 | 0 / 3 / 4 / 0 / 0 | 1 / 4 / 2 / 0 / 0 |
| Ying-Sin Chen | Teacher – Upper School Chinese | Upper School teacher | 7 | 3 | 0 | 0 / 3 / 4 / 0 / 0 | 0 / 6 / 1 / 0 / 0 |
| Emily Brosius | Teacher – Lower School/Middle School Art | Middle School | 6 | 0 | 2 | 0 / 0 / 2 / 4 / 0 | 0 / 0 / 0 / 5 / 1 |
| Eric Petenbrink | Teacher - Upper School History | Upper School teacher | 6 | 3 | 0 | 1 / 4 / 1 / 0 / 0 | 3 / 3 / 0 / 0 / 0 |
| Inga Kahre | Teacher - Upper School Math | Upper School teacher | 6 | 3 | 0 | 1 / 3 / 2 / 0 / 0 | 2 / 4 / 0 / 0 / 0 |
| Katrina Dawson | Teacher - Upper School English | Upper School teacher | 6 | 3 | 0 | 0 / 5 / 1 / 0 / 0 | 3 / 2 / 1 / 0 / 0 |
| Sarah Freehauf | Teacher - Upper School English | Upper School teacher | 6 | 3 | 0 | 0 / 2 / 4 / 0 / 0 | 0 / 5 / 1 / 0 / 0 |
| Sven Dubie | Teacher - Upper School Social Studies | Upper School teacher | 6 | 3 | 0 | 1 / 5 / 0 / 0 / 0 | 4 / 2 / 0 / 0 / 0 |
| Jacqueline Rosen | Lower School Instructional Assistant | Lower School and Hilbert Early Education | 5 | 2 | 1 | 0 / 0 / 0 / 3 / 2 | 0 / 0 / 0 / 4 / 1 |
| Lori Colcord | Lower School Counselor | Lower School and Hilbert Early Education | 5 | 2 | 1 | 0 / 0 / 0 / 3 / 2 | 0 / 0 / 0 / 4 / 1 |
| Nicole Tremblay | Theatre Director, Teacher - Middle & Upper School Drama | Upper School teacher | 5 | 3 | 0 | 0 / 1 / 2 / 2 / 0 | 0 / 3 / 1 / 1 / 0 |
| Peter Smith | Teacher - Upper School Social Studies, Model UN Advisor | Upper School teacher | 5 | 3 | 0 | 0 / 5 / 0 / 0 / 0 | 3 / 2 / 0 / 0 / 0 |

## Questions disabled and why

108 questions are disabled. 103 of them are out by a recorded decision (not about Park Tudor, or a list of Lower School or Middle School people only); each is listed with the judges' votes in `research/pt-specific/decisions.md`. The other 5 are out because of their scores:

| Question id | Prompt | Category | Answers | Why | Its three best answers and their final scores |
| --- | --- | --- | --- | --- | --- |
| pt-pt2-alumni-alumni-books | Name a book written by a Park Tudor or Tudor Hall alum, according to the author's Wikipedia page. | History & Legacy | 28 | No answer is commonly known: the best one, "Saint George and the Dragon", scores 3.00 out of 5, below the 3.2 an answer needs to be a schooler. | Saint George and the Dragon 3.00; Paris Was Yesterday 2.33; An American in Paris 2.00 |
| pt-pt2-alumni-ferrell-bluiett-minor-and-overseas-clubs | Name a G League or overseas pro basketball club that Yogi Ferrell or Trevon Bluiett has played for. | Athletics | 12 | No answer is commonly known: the best one, "Panathinaikos", scores 3.00 out of 5, below the 3.2 an answer needs to be a schooler. | Panathinaikos 3.00; Westchester Knicks 3.00; Long Island Nets 2.67 |
| pt-pt3-faculty-admissions-and-development-staff | Name a member of Park Tudor's admissions or development staff. | Faculty & Staff | 10 | No answer is commonly known: the best one, "Janine Huber", scores 1.94 out of 5, below the 3.2 an answer needs to be a schooler. | Janine Huber 1.94; Abby Ford 1.92; Emily Groves 1.69 |
| pt-pt3-maxpreps-assistant-coaches | Name an assistant coach listed on a Park Tudor varsity team's MaxPreps staff page. | Athletics | 11 | No answer is commonly known: the best one, "Max Johnson", scores 3.00 out of 5, below the 3.2 an answer needs to be a schooler. | Max Johnson 3.00; Dwayne Cobb 2.33; Megan Parcell 2.33 |
| pt-pt3-student-life-janet-flanner-visiting-artists | Name a person who has appeared in Park Tudor's Janet Flanner Visiting Artist Series since 2011. | Campus & Student Life | 40 | No answer is commonly known: the best one, "Anila Quayyum Agha", scores 2.00 out of 5, below the 3.2 an answer needs to be a schooler. | Anila Quayyum Agha 2.00; Sarah Urist Green 2.00; Sha Collier 2.00 |

Disabled questions keep their tiers in the overlay. The `questions` list in `src/bank/exclude.json` is rewritten at every run of the tier script, so an edit there does not last: a score-disabled question comes back when its scores change, and a decision is changed in `research/pt-specific/decide.mjs`.

## Questions served without a krillion

No answer of these questions passes the krillion tests of step 5. Their lowest-scoring answers are either not obscure enough here (own score above 2.0), well known in other questions (average everywhere above 2.5), or already the krillion of two other questions.

| Question id | Prompt | Answers | Its three lowest answers |
| --- | --- | --- | --- |
| pt-park-tudor-deep-cuts-named-administrators-2026-27 | Name a Park Tudor staff member printed with a job title in the school's 2026-27 College Profile or its Private Music Study brochure. | 9 | Jennifer Gulino: own 1.00, everywhere 2.80; Heather Teets: own 1.00, everywhere 3.71; Lamonte Kuskye: own 1.67, everywhere 3.19 |
| pt-pt2-programs-numbers-graduation-required-courses | Name a course that Park Tudor names in its minimum graduation requirements. | 10 | World Civilizations II: own 2.00, everywhere 3.13; English IV: own 2.67, everywhere 3.33; English III: own 2.67, everywhere 3.46 |
| pt-pt3-faculty-upper-school-teachers | Name a Park Tudor Upper School teacher. | 42 | Emma DePrez: own 1.00, everywhere 3.09; Madilyn Wincek: own 1.67, everywhere 3.36; Rebecca Belu-Henss: own 1.67, everywhere 3.49 |

## Answers two or more tiers away from your workbook

2068 answers have a workbook tier. 26 of the served ones ended two or more tiers away from it: 26 became rarer and 0 became more common. "Own score" already includes the workbook tier as a fourth rater. "Average everywhere" is the answer's average over all its questions, with the number of questions in brackets.

| Question id | Answer | Workbook tier | New tier | Raters (student, community, timer) | Own score | Average everywhere (questions) | Final score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pt-1 | Tiffany Venturi | rare | krillion | 2, 1, 2 | 1.27 | 1.61 (5) | 1.36 |
| pt-2 | Bethanie Cosman | rare | krillion | 1, 2, 1 | 1.02 | 1.60 (7) | 1.17 |
| pt-3 | Lily Forrestal | rare | krillion | 2, 1, 2 | 1.27 | 1.61 (7) | 1.36 |
| pt-5 | Jacob Kowal | rare | krillion | 2, 2, 2 | 1.53 | 1.90 (5) | 1.62 |
| pt-7 | Purdue Polytechnic Broad Ripple | schooler | deepcut | 2, 2, 1 | 2.25 | 1.96 (12) | 2.18 |
| pt-7 | Indiana School for the Deaf | schooler | deepcut | 1, 2, 1 | 2.00 | 1.72 (5) | 1.93 |
| pt-7 | Western Boone | rare | krillion | 1, 1, 1 | 1.38 | 1.38 (2) | 1.38 |
| pt-11 | Purdue Polytechnic Broad Ripple | schooler | deepcut | 2, 2, 1 | 2.25 | 1.96 (12) | 2.18 |
| pt-11 | Indiana School for the Deaf | schooler | krillion | 1, 2, 1 | 2.00 | 1.72 (5) | 1.93 |
| pt-13 | Warren Central | schooler | deepcut | 1, 1, 1 | 1.75 | 2.32 (9) | 1.89 |
| pt-14 | Brownsburg | schooler | deepcut | 1, 1, 2 | 2.00 | 2.44 (6) | 2.11 |
| pt-18 | Functions, Statistics and Trigonometry | rare | krillion | 2, 2, 1 | 1.88 | 1.88 (1) | 1.88 |
| pt-23 | Crew | rare | krillion | 2, 1, 1 | 1.63 | 1.31 (2) | 1.63 |
| pt-24 | Charlie Stewart | rare | krillion | 2, 2, 2 | 1.13 | 1.51 (9) | 1.22 |
| pt-44 | Mary McGonagle | schooler | deepcut | 2, 3, 3 | 2.00 | 2.32 (9) | 2.08 |
| pt-45 | Tracey Petrov | rare | krillion | 2, 2, 2 | 1.13 | 1.41 (5) | 1.20 |
| pt-46 | Kelly Rees | rare | krillion | 2, 2, 2 | 1.13 | 1.23 (8) | 1.15 |
| pt-47 | Winda Setyaweni | rare | krillion | 1, 2, 1 | 1.00 | 1.00 (3) | 1.00 |
| pt-49 | Winda Setyaweni | rare | krillion | 1, 2, 1 | 1.00 | 1.00 (3) | 1.00 |
| pt-51 | Hannah Herman | rare | krillion | 2, 2, 2 | 1.13 | 1.15 (6) | 1.13 |
| pt-52 | Lili Helmuth | rare | krillion | 1, 2, 2 | 1.00 | 1.08 (6) | 1.02 |
| pt-56 | Mary McGonagle | schooler | deepcut | 2, 3, 3 | 2.00 | 2.32 (9) | 2.08 |
| pt-58 | Mary McGonagle | schooler | deepcut | 3, 3, 2 | 2.00 | 2.32 (9) | 2.08 |
| pt-58 | Madison Quinnette | rare | krillion | 2, 2, 1 | 1.00 | 1.00 (5) | 1.00 |
| pt-66 | Tami | rare | krillion | 2, 1, 1 | 1.63 | 1.63 (1) | 1.63 |
| pt-73 | Indiana School for the Deaf | schooler | deepcut | 2, 1, 2 | 2.25 | 1.72 (5) | 2.12 |

## Every krillion

214 krillions. 19 were named as the gem by all three raters, 33 by two, 43 by one, and 119 are the lowest-scoring candidate because no rater's gem passed the tests. The highest own score of any krillion is 2.00.

| Question id | Prompt | Krillion | Raters (student, community, timer) | Workbook tier | Own score | Average everywhere (questions) | Final score | Gem votes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pt-1 | Name a Park Tudor English teacher. | Tiffany Venturi | 2, 1, 2 | rare | 1.27 | 1.61 (5) | 1.36 | 2 |
| pt-2 | Name a Park Tudor history teacher. | Bethanie Cosman | 1, 2, 1 | rare | 1.02 | 1.60 (7) | 1.17 | 1 |
| pt-3 | Name a Park Tudor math teacher. | Lily Forrestal | 2, 1, 2 | rare | 1.27 | 1.61 (7) | 1.36 | 1 |
| pt-4 | Name a Park Tudor music teacher. | Julie Scull | 1, 2, 2 | deepcut | 1.02 | 1.20 (7) | 1.07 | 0 |
| pt-5 | Name a Park Tudor science teacher. | Jacob Kowal | 2, 2, 2 | rare | 1.53 | 1.90 (5) | 1.62 | 3 |
| pt-6 | Name a school Park Tudor plays in boys basketball. | Terre Haute North Vigo | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-7 | Name a school Park Tudor plays in boys cross country. | Western Boone | 1, 1, 1 | rare | 1.38 | 1.38 (2) | 1.38 | 0 |
| pt-8 | Name a school Park Tudor plays in boys soccer. | Kokomo | 1, 1, 1 | none | 1.00 | 1.27 (5) | 1.07 | 0 |
| pt-9 | Name a school Park Tudor plays in football. | Shenandoah | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-10 | Name a school Park Tudor plays in girls basketball. | Richmond | 1, 1, 1 | none | 1.00 | 1.30 (6) | 1.07 | 0 |
| pt-11 | Name a school Park Tudor plays in girls cross country. | Indiana School for the Deaf | 1, 2, 1 | schooler | 2.00 | 1.72 (5) | 1.93 | 1 |
| pt-12 | Name a school Park Tudor plays in girls golf. | Union County | 1, 1, 1 | deepcut | 1.13 | 1.04 (3) | 1.10 | 0 |
| pt-13 | Name a school Park Tudor plays in girls lacrosse. | Crown Point | 1, 1, 1 | deepcut | 1.13 | 1.13 (1) | 1.13 | 0 |
| pt-14 | Name a school Park Tudor plays in girls soccer. | Lawrenceburg | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-15 | Name a school Park Tudor plays in girls volleyball. | Indiana School for the Deaf | 1, 1, 1 | none | 1.00 | 1.72 (5) | 1.18 | 1 |
| pt-16 | Name a Park Tudor English class. | Marketing Communications | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-17 | Name a Park Tudor fine arts class. | Applied Music: Musical Theatre | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-18 | Name a Park Tudor math class. | Functions, Statistics and Trigonometry | 2, 2, 1 | rare | 1.88 | 1.88 (1) | 1.88 | 2 |
| pt-19 | Name a Park Tudor science class. | Bioinformatics and Data Science | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-20 | Name a Park Tudor social studies class. | Social History and Ethics Seminar | 1, 1, 1 | deepcut | 1.13 | 1.15 (3) | 1.13 | 0 |
| pt-21 | Name a Park Tudor world languages class. | French VI Seminar | 1, 1, 1 | deepcut | 1.13 | 1.15 (3) | 1.13 | 0 |
| pt-22 | Name a Park Tudor club or organization. | Badminton Club | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-23 | Name a Park Tudor sport. | Crew | 2, 1, 1 | rare | 1.63 | 1.31 (2) | 1.63 | 2 |
| pt-24 | Name a current Park Tudor coach. | Charlie Stewart | 2, 2, 2 | rare | 1.13 | 1.51 (9) | 1.22 | 0 |
| pt-25 | Name a Park Tudor building. | Tennis Center | 2, 1, 2 | none | 1.67 | 1.67 (1) | 1.67 | 0 |
| pt-26 | Name a Park Tudor donor. | Tao Properties LLC | 1, 1, 1 | krillion | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-27 | Name a Park Tudor school break or long weekend. | February 12 School Closure | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-28 | Name a Park Tudor employee who attended Park Tudor. | Cathy Chapelle | 1, 1, 1 | deepcut | 1.00 | 1.00 (8) | 1.00 | 0 |
| pt-29 | Name a Park Tudor faculty member whose first name starts with A. | Allison Flook | 1, 2, 1 | krillion | 1.00 | 1.05 (7) | 1.01 | 2 |
| pt-30 | Name a Park Tudor faculty member whose first name starts with B. | Beth Whitehead | 1, 1, 2 | deepcut | 1.00 | 1.14 (7) | 1.03 | 1 |
| pt-31 | Name a Park Tudor faculty member whose first name starts with C. | Chloe English | 1, 1, 2 | deepcut | 1.00 | 1.17 (6) | 1.04 | 1 |
| pt-32 | Name a Park Tudor faculty member whose first name starts with E. | Emma Kirby | 1, 2, 1 | krillion | 1.00 | 1.00 (6) | 1.00 | 2 |
| pt-33 | Name a Park Tudor faculty member whose first name starts with J. | Jacqueline Fish | 1, 1, 1 | deepcut | 1.00 | 1.00 (7) | 1.00 | 0 |
| pt-34 | Name a Park Tudor faculty member whose first name starts with K. | Kathy Knisely | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-35 | Name a Park Tudor faculty member whose first name starts with L. | Lara Daniel | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-36 | Name a Park Tudor faculty member whose first name starts with M. | Makenzie Cerny | 1, 1, 1 | krillion | 1.00 | 1.00 (6) | 1.00 | 1 |
| pt-37 | Name a Park Tudor faculty member whose first name starts with S. | Sara South | 1, 1, 1 | deepcut | 1.00 | 1.03 (5) | 1.01 | 1 |
| pt-38 | Name a Park Tudor faculty member whose first name starts with T. | Tom McTamney | 1, 1, 1 | deepcut | 1.00 | 1.03 (6) | 1.01 | 1 |
| pt-39 | Name a Park Tudor faculty member whose last name starts with B. | Kate Broadbent | 1, 1, 1 | deepcut | 1.00 | 1.08 (6) | 1.02 | 1 |
| pt-40 | Name a Park Tudor faculty member whose last name starts with C. | Amber Chance | 1, 1, 1 | deepcut | 1.00 | 1.00 (4) | 1.00 | 0 |
| pt-41 | Name a Park Tudor faculty member whose last name starts with D. | Rachel Dabertin | 1, 1, 1 | deepcut | 1.00 | 1.00 (4) | 1.00 | 0 |
| pt-42 | Name a Park Tudor faculty member whose last name starts with F. | Allison Flook | 1, 1, 1 | krillion | 1.00 | 1.05 (7) | 1.01 | 1 |
| pt-43 | Name a Park Tudor faculty member whose last name starts with K. | Emma Kirby | 1, 1, 1 | krillion | 1.00 | 1.00 (6) | 1.00 | 1 |
| pt-44 | Name a Park Tudor faculty member whose last name starts with M. | Tom McTamney | 1, 1, 1 | deepcut | 1.00 | 1.03 (6) | 1.01 | 0 |
| pt-45 | Name a Park Tudor faculty member whose last name starts with P. | Tracey Petrov | 2, 2, 2 | rare | 1.13 | 1.41 (5) | 1.20 | 2 |
| pt-46 | Name a Park Tudor faculty member whose last name starts with R. | Kelly Rees | 2, 2, 2 | rare | 1.13 | 1.23 (8) | 1.15 | 1 |
| pt-47 | Name a Park Tudor faculty member whose last name starts with S. | Winda Setyaweni | 1, 2, 1 | rare | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-48 | Name a Park Tudor faculty member whose last name starts with W. | Ariana Wiggins | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-49 | Name a Park Tudor faculty member whose first name ends with A. | Winda Setyaweni | 1, 2, 1 | rare | 1.00 | 1.00 (3) | 1.00 | 1 |
| pt-50 | Name a Park Tudor faculty member whose first name ends with E. | Carrie Bragg | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-51 | Name a Park Tudor faculty member whose first name ends with H. | Hannah Herman | 2, 2, 2 | rare | 1.13 | 1.15 (6) | 1.13 | 2 |
| pt-52 | Name a Park Tudor faculty member whose first name ends with I. | Lili Helmuth | 1, 2, 2 | rare | 1.00 | 1.08 (6) | 1.02 | 1 |
| pt-53 | Name a Park Tudor faculty member whose first name ends with L. | April Thomas | 1, 1, 1 | deepcut | 1.00 | 1.00 (7) | 1.00 | 0 |
| pt-54 | Name a Park Tudor faculty member whose first name ends with N. | Kathryn Lerch | 1, 2, 1 | deepcut | 1.00 | 1.34 (5) | 1.09 | 1 |
| pt-55 | Name a Park Tudor faculty member whose first name ends with R. | Heather Hohlt | 1, 1, 1 | deepcut | 1.00 | 1.00 (5) | 1.00 | 0 |
| pt-56 | Name a Park Tudor faculty member whose first name ends with Y. | Kelly Norton | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-57 | Name a Park Tudor faculty member whose last name ends with D. | Holly Wood | 2, 2, 2 | deepcut | 1.00 | 1.38 (7) | 1.10 | 2 |
| pt-58 | Name a Park Tudor faculty member whose last name ends with E. | Madison Quinnette | 2, 2, 1 | rare | 1.00 | 1.00 (5) | 1.00 | 0 |
| pt-59 | Name a Park Tudor faculty member whose last name ends with H. | Jacqueline Fish | 1, 1, 1 | deepcut | 1.00 | 1.00 (7) | 1.00 | 0 |
| pt-60 | Name a Park Tudor faculty member whose last name ends with N. | Jacqueline Rosen | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-61 | Name a Park Tudor faculty member whose last name ends with R. | Michael Webster | 2, 1, 1 | deepcut | 1.00 | 1.03 (6) | 1.01 | 1 |
| pt-62 | Name a Park Tudor faculty member whose last name ends with S. | April Thomas | 1, 1, 1 | deepcut | 1.00 | 1.00 (7) | 1.00 | 0 |
| pt-63 | Name a Park Tudor faculty member whose last name ends with T. | Heather Hohlt | 1, 1, 1 | deepcut | 1.00 | 1.00 (5) | 1.00 | 0 |
| pt-64 | Name a Park Tudor faculty member whose last name ends with Y. | Kathy Knisely | 1, 1, 1 | deepcut | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-65 | Name a Park Tudor Head of School. Acting and interim heads count. | Thomas E. Black, Jr. | 1, 1, 1 | krillion | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-66 | Name a first name shared by at least two Park Tudor faculty members. | Tami | 2, 1, 1 | rare | 1.63 | 1.63 (1) | 1.63 | 3 |
| pt-67 | Name a school in the PAAC. | Seton Catholic | 1, 1, 1 | deepcut | 1.13 | 1.08 (3) | 1.11 | 1 |
| pt-68 | Name a school Park Tudor plays in baseball. | Donelson Christian Academy | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 1 |
| pt-69 | Name a school Park Tudor plays in boys lacrosse. | Carroll | 1, 1, 1 | krillion | 1.00 | 1.17 (2) | 1.00 | 0 |
| pt-70 | Name a school Park Tudor plays in boys volleyball. | Providence Cristo Rey | 2, 2, 1 | none | 1.67 | 2.04 (9) | 1.76 | 2 |
| pt-71 | Name a school Park Tudor plays in girls tennis. | Jasper | 1, 1, 1 | deepcut | 1.13 | 1.56 (2) | 1.13 | 1 |
| pt-72 | Name a school Park Tudor plays in softball. | Horizon Christian | 1, 1, 1 | deepcut | 1.13 | 1.04 (3) | 1.10 | 0 |
| pt-73 | Name a school Park Tudor competes against in track and field (boys or girls). | Indiana Math and Science Academy | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-74 | Name a restaurant within 5 miles of Park Tudor. | Aroma | 1, 1, 1 | deepcut | 1.13 | 1.13 (1) | 1.13 | 0 |
| pt-75 | Name a town or city within 30 minutes of Park Tudor. | North Crows Nest | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-76 | Name a street within 3 miles of Park Tudor. | Rural Street | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-77 | Name a Park Tudor faculty member whose last name starts with L. | Eva-Maria Lemon | 2, 1, 2 | deepcut | 1.13 | 1.02 (6) | 1.10 | 0 |
| pt-78 | Name a Park Tudor faculty member whose last name ends with A. | Sheila Bilimoria | 2, 2, 1 | deepcut | 1.00 | 1.13 (5) | 1.03 | 2 |
| pt-79 | Name a Park Tudor faculty member whose last name ends with L. | Lara Daniel | 1, 2, 2 | deepcut | 1.00 | 1.00 (6) | 1.00 | 1 |
| pt-colleges-and-academics-pt-ap-exams-2026 | Name an AP exam subject Park Tudor students took in 2026. | Music Theory | 1, 1, 1 | none | 1.00 | 1.70 (4) | 1.17 | 2 |
| pt-colleges-and-academics-pt-college-matriculation-2022-2026 | Name a college a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | American Musical and Dramatic Academy | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-colleges-and-academics-pt-most-popular-colleges-2022-2026 | Name a college that three or more Park Tudor graduates from the classes of 2022 through 2026 attended. | Savannah College of Art and Design | 1, 1, 1 | none | 1.00 | 1.42 (4) | 1.10 | 1 |
| pt-park-tudor-deep-cuts-calendar-events-2026-27 | Name an event printed on Park Tudor's 2026-27 overview calendar that is not a break, holiday or conference day. | College Application Work Day | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-park-tudor-deep-cuts-campus-namesakes | Name a person or family that a Park Tudor building or campus space is named after. | Jane Holton | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-park-tudor-deep-cuts-private-study-areas | Name an area of study offered through Park Tudor's private music and dance study program. | Ukulele | 1, 1, 2 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-park-tudor-deep-cuts-state-championship-years | Name a calendar year in which a Park Tudor team won an IHSAA state championship. | 1990 | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-park-tudor-deep-cuts-state-final-opponents | Name a school Park Tudor beat in the final of an IHSAA team state championship. | Terre Haute South | 1, 1, 1 | none | 1.00 | 1.11 (3) | 1.03 | 0 |
| pt-park-tudor-deep-cuts-upper-school-curriculum-areas | Name one of the ten subject-area headings in Park Tudor's Upper School curriculum. | Global Scholars Program | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-pt-academics-advanced-or-seminar-classes | Name a Park Tudor class with "Advanced" or "Seminar" in its title. | Social History and Ethics Seminar | 2, 1, 1 | none | 1.33 | 1.15 (3) | 1.29 | 1 |
| pt-pt-academics-ap-classes | Name an AP class offered at Park Tudor. | Latin IV AP | 1, 1, 1 | none | 1.00 | 2.03 (5) | 1.26 | 0 |
| pt-pt-academics-music-classes-and-ensembles | Name a Park Tudor music class or ensemble. | New Edition | 2, 2, 2 | none | 2.00 | 1.94 (2) | 2.00 | 2 |
| pt-pt-academics-one-semester-classes | Name a one-semester class at Park Tudor. | Digital Content Creation | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt-academics-single-word-classes | Name a Park Tudor class whose title is a single word. | Microbiology | 1, 1, 1 | none | 1.00 | 1.56 (2) | 1.00 | 2 |
| pt-pt-academics-upper-level-language-classes | Name a Park Tudor world language class at level IV or higher. | Chinese IV | 2, 2, 2 | none | 2.00 | 2.06 (2) | 2.00 | 3 |
| pt-pt-academics-visual-arts-classes | Name a Park Tudor visual arts class. | Studio 72 | 2, 1, 1 | none | 1.33 | 1.17 (2) | 1.33 | 1 |
| pt-pt-athletics-pt-former-head-coaches | Name a former Park Tudor varsity head coach. | Bill Burgman | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt-faculty-director-in-job-title | Name a Park Tudor employee with "Director" in their job title. | Carrie Bragg | 1, 2, 1 | none | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-pt-faculty-last-name-ends-with-k | Name a Park Tudor faculty member whose last name ends with K. | Emily Schick | 2, 2, 3 | none | 1.33 | 1.28 (6) | 1.32 | 0 |
| pt-pt-faculty-last-name-starts-with-g | Name a Park Tudor faculty member whose last name starts with G. | Stephen Greiner | 1, 2, 3 | none | 1.00 | 1.58 (5) | 1.15 | 1 |
| pt-pt-history-milestone-years | Name a year when Park Tudor or one of its predecessor schools was founded, renamed, moved, or merged. | 1928 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt-history-notable-alumni | Name a notable Park Tudor alum (Tudor Hall and Park School alumni count). | Bertina Foltz | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt-local-parks-within-5-miles | Name a park within 5 miles of Park Tudor. | Arsenal Park | 1, 1, 1 | none | 1.00 | 1.33 (2) | 1.00 | 0 |
| pt-pt-opponents-baseball-wins-2026 | Name a school the Park Tudor baseball team beat in the 2026 season. | Wapahani | 1, 1, 1 | none | 1.00 | 1.06 (2) | 1.00 | 0 |
| pt-pt-opponents-boys-basketball-wins-2025-26 | Name a school the Park Tudor boys basketball team beat in the 2025-26 season. | Indian Creek | 1, 1, 1 | none | 1.00 | 1.19 (2) | 1.00 | 0 |
| pt-pt-opponents-boys-golf-opponents | Name a school Park Tudor faces in boys golf. | Arsenal Tech | 1, 1, 1 | none | 1.00 | 2.13 (12) | 1.28 | 1 |
| pt-pt-opponents-boys-lacrosse-wins-2026 | Name a school the Park Tudor boys lacrosse team beat in the 2026 season. | Argos | 1, 1, 1 | none | 1.00 | 1.06 (2) | 1.00 | 0 |
| pt-pt-student-life-pt-annual-events-and-traditions | Name an annual Park Tudor event or tradition that is not a break or day off. | Fall Family Festival | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 1 |
| pt-pt-student-life-pt-building-years | Name a year in which a current Park Tudor campus building was built. | 1976 | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt2-alumni-alumni-born-1980-or-later | Name a Park Tudor alum born in 1980 or later who has a Wikipedia article. | Melanie Wood | 1, 1, 1 | none | 1.00 | 1.75 (4) | 1.19 | 2 |
| pt-pt2-alumni-arts-and-entertainment-alumni | Name a Park Tudor alum known as a writer, performer, musician, filmmaker, artist or fashion figure (Tudor Hall, Park School and Brooks School alumni count). | Ayun Halliday | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-division-i-athletes | Name a Park Tudor alum from the class of 2017 or earlier who played or signed to play a varsity sport at a Division I university, according to Wikipedia. | Brandon Tiassum | 1, 2, 1 | none | 1.33 | 1.17 (2) | 1.33 | 1 |
| pt-pt2-alumni-scholars-leaders-alumni | Name a Park Tudor alum known in science, medicine, scholarship, architecture, business, politics or philanthropy (Tudor Hall and Park School alumni count). | Allison Brashear | 1, 1, 1 | none | 1.00 | 1.17 (2) | 1.00 | 0 |
| pt-pt2-alumni-sports-figures-alumni | Name a Park Tudor alum who became a pro athlete, a pro sports broadcaster, or an owner or top executive of a pro team (Park School alumni count). | Neil Funk | 1, 1, 1 | none | 1.00 | 1.22 (3) | 1.06 | 2 |
| pt-pt2-alumni-tudor-hall-alumnae | Name a notable woman who attended Tudor Hall School for Girls before it merged with Park School in 1970. | Gertrude Sawyer | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt2-arts-publications-arts-events-2022-2026 | Name a concert, show or other arts event that Park Tudor students or the fine arts program took part in between 2022 and 2026. | Applied Music at The Cabaret | 2, 2, 1 | none | 1.67 | 1.67 (1) | 1.67 | 2 |
| pt-pt2-arts-publications-school-publications | Name a publication put out by Park Tudor, its students or its predecessor schools, past or present. | PT2020 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-arts-publications-student-stage-productions | Name a play or musical that Park Tudor Upper School or Middle School students have staged since 2011. | You Can't Take It with You | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 1 |
| pt-pt2-athletics-history-boys-basketball-sectional-years | Name a year the Park Tudor boys basketball team won an IHSAA sectional title. | 2001 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 1 |
| pt-pt2-athletics-history-boys-basketball-state-finals-coaches | Name an assistant coach, or the 2010 and 2012 head coach, on the Park Tudor boys basketball staff at the 2010, 2012, 2014 or 2015 state finals. | David Dawson | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-boys-basketball-state-finals-players | Name a player on a Park Tudor boys basketball roster at the 2010, 2012, 2014 or 2015 state finals. | Aidan Baker | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-boys-basketball-tournament-opponents-2010-2015 | Name a school the Park Tudor boys basketball team played in the IHSAA state tournament in 2010, 2012, 2014 or 2015. | Clarksville | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-boys-golf-sectional-years | Name a year the Park Tudor boys golf team won an IHSAA sectional title. | 2006 | 1, 1, 1 | none | 1.00 | 1.20 (5) | 1.05 | 2 |
| pt-pt2-athletics-history-boys-soccer-sectional-years | Name a year through 2025 in which the Park Tudor boys soccer team won an IHSAA sectional title. | 1994 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 1 |
| pt-pt2-athletics-history-boys-tennis-state-finals-years | Name a year the Park Tudor boys tennis team played in the IHSAA team state finals. | 1990 | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 1 |
| pt-pt2-athletics-history-girls-soccer-sectional-years | Name a year through 2025 in which the Park Tudor girls soccer team won an IHSAA sectional title. | 2012 | 1, 1, 2 | none | 1.33 | 2.33 (5) | 1.58 | 1 |
| pt-pt2-athletics-history-girls-tennis-state-finals-years | Name a year the Park Tudor girls tennis team played in the IHSAA team state finals. | 1980 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 1 |
| pt-pt2-athletics-history-individual-state-champions | Name a Park Tudor athlete from the class of 2022 or earlier who won an IHSAA state title in tennis singles or doubles or in a girls track and field event. | Brooke Sagalowsky | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-sectional-title-teams | Name a Park Tudor team, such as boys tennis, that has won an IHSAA sectional title. | Girls Golf | 2, 1, 2 | none | 1.67 | 1.67 (2) | 1.67 | 3 |
| pt-pt2-athletics-history-state-final-head-coaches | Name a head coach who led a Park Tudor team to an IHSAA state championship game or match, win or lose. | Bob Hildebrand | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-statewide-honors-through-2022 | Name a Park Tudor athlete from the class of 2022 or earlier who won an IHSAA Mental Attitude Award or was named Gatorade Indiana Player of the Year, a McDonald's All-American or a Parade All-American. | Ashley Walker | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-tennis-individual-state-runners-up | Name a Park Tudor tennis player who finished as IHSAA state runner-up in singles or doubles. | Ali Lebovits | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-athletics-history-tennis-state-finals-opponents | Name a school a Park Tudor tennis team, boys or girls, has played in a match at the IHSAA team state finals. | Castle | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-clubs-competitions-pt-non-ihsaa-competition-honors | Name a competition outside IHSAA sports in which Park Tudor or a Park Tudor student has won a title or top award, or reached the state tournament. | National Catapult Contest | 1, 1, 2 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-pt2-history-deep-former-campus-sites | Name a street, estate or building where Park Tudor or one of its predecessor schools has been located. | Blossom Heath | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-foster-hall-and-orchard-people | Name a person in the history of Foster Hall or of the Lilly orchard land that became Park Tudor's campus. | Fletcher Hodges Jr. | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-foster-hall-features | Name an architectural or landscape feature of Foster Hall and its original grounds that is described in the building's National Register nomination. | Brick entrance piers | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-park-school-alumni | Name a man with a published biography who attended Park School or the Brooks School for Boys before the 1970 merger. | Bruz Fletcher | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt2-history-deep-trustees-and-benefactors | Name a trustee, board member or major benefactor of Park Tudor, Park School or Tudor Hall who has a Wikipedia or Encyclopedia of Indianapolis biography. | Charles E. Golden | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-programs-numbers-acc-on-matriculation-list | Name an Atlantic Coast Conference (ACC) school that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Southern Methodist University | 2, 2, 1 | none | 1.67 | 2.10 (7) | 1.77 | 0 |
| pt-pt2-programs-numbers-ap-exams-by-independent-study-2026 | Name an AP exam that Park Tudor students took in 2026 by independent study, with no AP class for it at school. | Chinese Language | 2, 2, 2 | none | 2.00 | 1.83 (2) | 2.00 | 3 |
| pt-pt2-programs-numbers-big-ten-on-matriculation-list | Name a Big Ten school that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | University of Maryland | 2, 2, 2 | none | 2.00 | 1.73 (5) | 1.93 | 1 |
| pt-pt2-programs-numbers-colleges-class-of-2026 | Name a college that a Park Tudor graduate from the Class of 2026 enrolled at. | Goshen College | 1, 1, 1 | none | 1.00 | 1.00 (5) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-east-region | Name a college that Park Tudor's 2026-27 College Profile lists in the East region of its 2022-2026 matriculation list. | Anna Maria College | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-in-california-on-matriculation-list | Name a college in California that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Claremont McKenna College | 2, 2, 2 | none | 2.00 | 1.67 (3) | 1.92 | 3 |
| pt-pt2-programs-numbers-colleges-in-illinois-on-matriculation-list | Name a college in Illinois that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Aurora University | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-in-indiana-on-matriculation-list | Name an Indiana college that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Holy Cross College | 1, 1, 1 | none | 1.00 | 1.00 (4) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-in-massachusetts-on-matriculation-list | Name a college in Massachusetts that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Anna Maria College | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-in-new-york-on-matriculation-list | Name a college in New York that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | The New School | 2, 2, 2 | none | 2.00 | 1.33 (3) | 1.83 | 2 |
| pt-pt2-programs-numbers-colleges-in-ohio-on-matriculation-list | Name a college in Ohio that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Bluffton University | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-midwest-region | Name a college that Park Tudor's 2026-27 College Profile lists in the Midwest region of its 2022-2026 matriculation list. | Indiana University Kokomo | 1, 1, 1 | none | 1.00 | 1.00 (5) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-south-region | Name a college that Park Tudor's 2026-27 College Profile lists in the South region of its 2022-2026 matriculation list. | Florida Gulf Coast University | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-two-or-more-class-of-2026 | Name a college that two or more Park Tudor graduates from the Class of 2026 enrolled at. | Wabash College | 2, 2, 2 | none | 2.00 | 2.33 (8) | 2.08 | 3 |
| pt-pt2-programs-numbers-colleges-west-region | Name a college that Park Tudor's 2026-27 College Profile lists in the West region of its 2022-2026 matriculation list. | University of Hawaii, Manoa | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 2 |
| pt-pt2-programs-numbers-colleges-with-compass-direction-in-name | Name a college with north, south, east or west in its name that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Indiana University Southeast | 1, 1, 1 | none | 1.00 | 1.00 (5) | 1.00 | 0 |
| pt-pt2-programs-numbers-colleges-with-state-in-name | Name a college with the word "State" in its name that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | California Polytechnic State University, San Luis Obispo | 1, 1, 1 | none | 1.00 | 1.00 (4) | 1.00 | 0 |
| pt-pt2-programs-numbers-gpa-scale-values | Name a grade-point value on the GPA scale Park Tudor prints for letter grades A through D. | 3.667 | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-pt2-programs-numbers-profile-honors-and-recognitions | Name an academic honor or recognition level that Park Tudor counts or describes in its 2026-27 College Profile. | Presidential Scholar Candidate | 1, 2, 2 | none | 1.67 | 1.67 (1) | 1.67 | 2 |
| pt-pt2-programs-numbers-sec-on-matriculation-list | Name a Southeastern Conference (SEC) school that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | University of Texas | 2, 2, 2 | none | 2.00 | 2.25 (4) | 2.06 | 3 |
| pt-pt2-programs-numbers-states-on-matriculation-list | Name a U.S. state, or the federal district, with a college that a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | Rhode Island | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 2 |
| pt-pt2-programs-numbers-theatre-and-speech-classes | Name a class under the Theatre & Speech heading of Park Tudor's Upper School curriculum. | Acting: Text in Performance | 2, 2, 2 | none | 2.00 | 1.71 (3) | 1.93 | 2 |
| pt-pt3-athletics-athletics-department-staff | Name a Park Tudor athletic director or assistant athletic director, the team doctor, the athletic trainer or the strength and conditioning teacher. | Ann Kizer | 2, 2, 2 | none | 2.00 | 2.42 (10) | 2.10 | 2 |
| pt-pt3-athletics-coach-of-the-year | Name a winner of the Park Tudor Booster Club's Coach of the Year award from 2004 through 2023. | Andrea Calvert Sanders | 1, 1, 1 | none | 1.00 | 1.33 (2) | 1.00 | 0 |
| pt-pt3-athletics-fall-head-coaches | Name the head coach of a Park Tudor fall sport in 2026. | Steve Lebovits | 2, 2, 2 | none | 2.00 | 2.38 (2) | 2.00 | 1 |
| pt-pt3-athletics-fall-sports | Name a sport Park Tudor students compete in during the fall season. | Crew | 1, 1, 1 | none | 1.00 | 1.31 (2) | 1.00 | 2 |
| pt-pt3-athletics-middle-school-sports | Name a sport with a Park Tudor Middle School team. | Boys Volleyball | 1, 1, 1 | none | 1.00 | 1.64 (5) | 1.16 | 2 |
| pt-pt3-athletics-teams-with-jv | Name a Park Tudor team that also has a JV squad, such as boys soccer. | Boys Golf | 1, 1, 1 | none | 1.00 | 2.32 (8) | 1.33 | 3 |
| pt-pt3-athletics-varsity-teams | Name one of Park Tudor's 21 varsity teams, such as boys tennis. | Boys Volleyball | 1, 1, 1 | none | 1.00 | 1.64 (5) | 1.16 | 3 |
| pt-pt3-athletics-winter-spring-sports | Name a sport Park Tudor plays in the winter or spring season. | Golf | 2, 2, 2 | none | 2.00 | 2.32 (8) | 2.08 | 0 |
| pt-pt3-faculty-art-theatre-dance-staff | Name a Park Tudor teacher or director of visual art, theatre or dance. | Emily Brosius | 2, 3, 2 | none | 1.73 | 1.68 (8) | 1.72 | 1 |
| pt-pt3-faculty-assistant-and-associate-directors | Name a Park Tudor employee whose job title says Assistant Director, Associate Director, Assistant Athletic Director or Assistant Head of School. | Beth Whitehead | 1, 1, 1 | none | 1.00 | 1.14 (7) | 1.03 | 0 |
| pt-pt3-faculty-coordinators-and-managers | Name a Park Tudor employee with "Coordinator" or "Manager" in their job title. | Michael Webster | 2, 1, 1 | none | 1.00 | 1.03 (6) | 1.01 | 0 |
| pt-pt3-faculty-counselors-and-psychologists | Name a member of Park Tudor's college counseling staff or a school counselor or psychologist. | Lori Colcord | 1, 2, 1 | none | 1.00 | 1.17 (6) | 1.04 | 1 |
| pt-pt3-faculty-department-chairs-and-division-directors | Name a Park Tudor academic department chair or the director of the Lower, Middle or Upper School. | Mary McGonagle | 2, 3, 1 | none | 2.00 | 2.32 (9) | 2.08 | 1 |
| pt-pt3-faculty-emily-or-jennifer | Name a Park Tudor faculty or staff member whose first name is Emily or Jennifer. | Jennifer Hufford | 1, 1, 1 | none | 1.00 | 1.12 (10) | 1.03 | 0 |
| pt-pt3-faculty-employees-who-coach | Name a current Park Tudor faculty or staff member who is also a coach or a past Booster Club Coach of the Year. | Tami Roth | 2, 1, 2 | none | 1.07 | 1.62 (8) | 1.21 | 2 |
| pt-pt3-faculty-first-name-double-letter | Name a Park Tudor faculty member whose first name has a double letter. | Shannon Chapman | 1, 1, 1 | none | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-pt3-faculty-first-name-eight-letters-or-more | Name a Park Tudor faculty member whose first name has eight or more letters. | Eva-Maria Lemon | 2, 1, 1 | none | 1.00 | 1.02 (6) | 1.01 | 1 |
| pt-pt3-faculty-first-name-three-letters-or-fewer | Name a Park Tudor faculty member whose first name has three letters or fewer. | Eli Salatich | 2, 2, 1 | none | 1.17 | 1.06 (6) | 1.14 | 1 |
| pt-pt3-faculty-hyphenated-or-two-word-names | Name a Park Tudor faculty member with a hyphenated first name, a hyphenated last name or a two-word last name. | Katy Gentry McCord | 1, 1, 1 | none | 1.00 | 1.08 (8) | 1.02 | 0 |
| pt-pt3-faculty-last-name-double-letter | Name a Park Tudor faculty member whose last name has a double letter. | Ariana Wiggins | 1, 1, 1 | none | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-pt3-faculty-last-name-four-letters-or-fewer | Name a Park Tudor faculty member whose last name has four letters or fewer. | Abby Ford | 1, 1, 1 | none | 1.00 | 1.17 (9) | 1.04 | 0 |
| pt-pt3-faculty-last-name-starts-with-h | Name a Park Tudor faculty member whose last name starts with H. | Lili Helmuth | 1, 2, 3 | none | 1.00 | 1.08 (6) | 1.02 | 0 |
| pt-pt3-faculty-last-name-starts-with-vowel | Name a Park Tudor faculty member whose last name begins with a vowel. | Monica Untama | 2, 1, 1 | none | 1.00 | 1.07 (5) | 1.02 | 0 |
| pt-pt3-faculty-last-name-ten-letters-or-more | Name a Park Tudor faculty member whose last name has ten or more letters. | Carrie Blankenbaker | 1, 2, 2 | none | 1.00 | 1.10 (7) | 1.02 | 2 |
| pt-pt3-faculty-private-lesson-faculty | Name a Park Tudor private-lesson or adjunct music or dance instructor. | Jessica Spiars | 1, 1, 2 | none | 1.33 | 1.14 (7) | 1.28 | 0 |
| pt-pt3-faculty-same-initials | Name a Park Tudor faculty member whose first name and last name begin with the same letter. | Cathy Chapelle | 1, 1, 1 | none | 1.00 | 1.00 (8) | 1.00 | 0 |
| pt-pt3-faculty-school-administration-page | Name a member of Park Tudor's senior administration as listed on the school's School Administration page. | Emily Groves | 2, 2, 2 | none | 1.50 | 1.28 (9) | 1.44 | 3 |
| pt-pt3-faculty-shared-surnames | Name a surname shared by at least two Park Tudor faculty or staff members. | Salatich | 1, 2, 2 | none | 1.67 | 1.67 (1) | 1.67 | 2 |
| pt-pt3-faculty-specialists-and-officers | Name a Park Tudor employee with "Specialist" or "Officer" in their job title. | Kelly Norton | 1, 1, 1 | none | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-pt3-faculty-technology-staff | Name a member of Park Tudor's technology staff or its computer science teacher. | Mallory Jurkash | 1, 2, 2 | none | 1.00 | 1.11 (6) | 1.03 | 1 |
| pt-pt3-faculty-wellness-and-athletics-staff | Name a Park Tudor health and wellness teacher or athletics administrator. | Ann Kizer | 2, 2, 1 | none | 1.67 | 2.42 (10) | 1.85 | 1 |
| pt-pt3-faculty-world-language-teachers | Name a Park Tudor world language teacher in any division. | Charlie Stewart | 2, 2, 2 | none | 1.00 | 1.51 (9) | 1.13 | 2 |
| pt-pt3-history-board-directors-and-trustees | Name a member of Park Tudor's Board of Directors or Board of Trustees. | Adrienne Sims | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-history-distinguished-alumni-award | Name a recipient of Park Tudor's Distinguished Alumni Award. | Alan Keller | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-history-history-page-buildings | Name a campus building or facility whose opening, construction or renovation is dated on Park Tudor's history page. | Hilbert Early Education Center | 2, 2, 2 | none | 2.00 | 1.94 (2) | 2.00 | 3 |
| pt-pt3-history-history-page-milestone-years | Name a year that Park Tudor's own history page gives for a founding, purchase, move, renaming, gift, merger or building opening. | 1923 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-history-history-page-people | Name a person whose full name appears in the story on Park Tudor's history page as a founder, donor, visitor or building namesake. The lists of heads do not count. | Alma Whitford | 1, 1, 1 | none | 1.00 | 1.33 (2) | 1.00 | 0 |
| pt-pt3-history-pre-merger-heads | Name a head of Tudor Hall or Park School before the 1970 merger. | Clifton O. Page | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-history-young-alumni-and-phoenix-features | Name an alum who has won Park Tudor's Young Alumni Impact Award or has a Phoenix magazine feature on the school's Notable Alumni page. | Bob Markley | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-maxpreps-basketball-wins-by-20-2025-26 | Name a school a Park Tudor varsity basketball team, boys or girls, beat by 20 or more points in the 2025-26 season. | Greenwood | 2, 2, 2 | none | 2.00 | 1.61 (5) | 1.90 | 3 |
| pt-pt3-maxpreps-boys-soccer-shutouts-2025-2026 | Name a school the Park Tudor boys soccer team shut out in a win in the 2025 or 2026 season. | Greenfield-Central | 1, 1, 1 | none | 1.00 | 1.19 (4) | 1.05 | 0 |
| pt-pt3-maxpreps-girls-soccer-shutouts-2025-2026 | Name a school the Park Tudor girls soccer team shut out in a win in the 2025 or 2026 season. | Lawrenceburg | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt3-maxpreps-girls-volleyball-sweeps-2025-2026 | Name a school the Park Tudor girls volleyball team swept 3-0 in the 2025 or 2026 season. | Central Christian Academy | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt3-maxpreps-postseason-exits-2025-26-fall-2026 | Name a school that knocked a Park Tudor varsity team out of the postseason in the 2025-26 school year or fall 2026. | Monrovia | 2, 1, 2 | none | 1.67 | 1.37 (9) | 1.59 | 2 |
| pt-pt3-student-life-annual-arts-performances | Name a performance or production that Park Tudor's arts pages say students put on every year. | Student-Led One-Acts | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-pt3-student-life-arts-spaces-groups-and-programs | Name an arts space, group, series, contest or trip named on the arts pages of Park Tudor's website, leaving out classes and shows. | Spoleto Study Abroad | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-student-life-basketball-team-levels | Name a basketball team Park Tudor fields, from sixth grade through varsity, by level and by boys or girls. | JV White Boys | 2, 1, 1 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-pt3-student-life-business-law-politics-clubs | Name an Upper School club on Park Tudor's official club list that is about business, investing, law, politics or leadership. | Contemporary Legal Issues and Politics | 1, 1, 1 | none | 1.00 | 1.13 (3) | 1.03 | 0 |
| pt-pt3-student-life-clubs-without-club-in-name | Name an Upper School club on Park Tudor's official club list that does not have the word "Club" in its name. | EC Compass | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt3-student-life-fast-facts-numbers | Name a number printed in Park Tudor's Fast Facts, such as its count of clubs. | 5 million | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-student-life-middle-school-clubs-lower-school-activities | Name a Middle School annual club or a Lower School activity listed on Park Tudor's Clubs & Activities page. | After School Exploration classes | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt3-student-life-music-page-ensembles-and-programs | Name a grades 7-12 music class or ensemble, or a music program, listed on the Music page of Park Tudor's website. | Renaissance Ensemble | 1, 1, 2 | none | 1.33 | 1.33 (1) | 1.33 | 2 |
| pt-pt3-student-life-service-and-health-clubs | Name an Upper School club on Park Tudor's official club list that is devoted to service, charity, kindness or health. | The Caroline Symmes Club | 2, 2, 1 | none | 1.67 | 1.50 (2) | 1.67 | 2 |
| pt-pt3-student-life-student-unions-and-alliances | Name an Upper School club on Park Tudor's official club list with "Union" or "Alliance" in its name. | Indian & Pakistani Student Union | 2, 2, 2 | none | 2.00 | 1.85 (3) | 1.96 | 2 |

## Answers moved by the shape rules

| Question id | Answer | Final score | Tier by score | Tier given | Why |
| --- | --- | --- | --- | --- | --- |
| pt-77 | Ahrod Lloyd | 2.50 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-park-tudor-deep-cuts-state-final-opponents | Fort Wayne Canterbury | 4.00 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-park-tudor-deep-cuts-state-final-opponents | Lafayette Central Catholic | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt-student-life-pt-building-years | 2021 | 4.19 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-alumni-arts-and-entertainment-alumni | Micah Johnson | 2.63 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-alumni-tudor-hall-alumnae | Janet Flanner | 2.55 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-athletics-history-boys-basketball-state-finals-coaches | April McDivitt | 2.00 | deepcut | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-athletics-history-boys-golf-sectional-years | 2019 | 4.10 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-boys-tennis-state-finals-years | 2018 | 4.14 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-individual-state-champions | Katie Martzolf | 3.67 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-individual-state-champions | Hannah Farley | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-athletics-history-state-final-head-coaches | Ed Schilling | 3.83 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-tennis-individual-state-runners-up | Aidan Harris | 3.33 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-tennis-individual-state-runners-up | Danny Rayl | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-history-deep-park-school-alumni | Allen W. Clowes | 3.94 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-history-deep-park-school-alumni | Richard M. Fairbanks | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-faculty-coordinators-and-managers | Jennifer Gulino | 3.70 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-faculty-private-lesson-faculty | Missy Berny | 2.91 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-faculty-specialists-and-officers | Marty Mehringer | 2.74 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-history-board-directors-and-trustees | Ersal Ozdemir | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-history-pre-merger-heads | I. Hilda Stewart | 2.00 | deepcut | schooler | fewer than two common answers: the next highest-scoring answer was promoted |

## Hand corrections

23 tiers in 9 questions were changed by hand after the script ran. A sceptical read of the result found them: a name students know that was scored too rare for one prompt, or a krillion that was moved or dropped. The hand corrections for well-known Upper School faculty that an earlier version needed are gone: step 2 now gives those people the more common tier by rule. They are kept in `src/bank/overlays/97-hand-tiers.json`, which applies last, sets tiers only and gives a reason for every entry. The tables above show the script's result before these changes. `self-check.mjs` expects the hand tier for these answers and leaves them out of the "lower score never has a more common tier" count.

| Question id | Answer | Final score | Tier by script | Tier by hand | Why |
| --- | --- | --- | --- | --- | --- |
| pt-5 | Les McSparrin | 2.51 | rare | schooler | Science Department Chair in the faculty directory and schooler or plankton in the other subject and Upper School lists; the division step lifts him from deepcut to rare here (final 2.51), still one step short. |
| pt-pt-faculty-director-in-job-title | Nicole Tremblay | 1.98 | deepcut | rare | Theatre Director and Upper School drama teacher in the faculty directory; all three raters scored her 1 for this prompt, so even after the division step she is a deepcut here (final 1.98). |
| pt-pt3-faculty-upper-school-teachers | Joseph Fumusa | 2.59 | rare | schooler | Plankton or schooler in every other question he is in, plankton in the history-teacher question; rare only here. The division step does not apply in this question because every answer is an Upper School teacher. |
| pt-24 | Kirsten Edwards | 3.05 | rare | schooler | Head volleyball coach on the school's athletics staff page; her final score here (3.05) sits just under the 3.2 cut-off for schooler. The division step leaves her alone because her title names a coaching role. |
| pt-24 | Andrew Kiernan | 3.10 | rare | schooler | Schooler in his three other coaching questions; his final score here (3.10) sat just under the 3.2 cut-off. |
| pt-27 | Memorial Day | 2.13 | deepcut | rare | Final score 2.13, just under the 2.2 cut-off for rare; the sceptical read found deepcut too rare for a national holiday. |
| pt-25 | Hilbert Early Education Center | 1.88 | deepcut | rare | Sceptical read: a campus building students know by name; deepcut (final 1.88) was too rare. |
| pt-25 | Foster Hall | 2.13 | deepcut | rare | Sceptical read: a campus building students know by name; final score 2.13 sat just under the 2.2 cut-off for rare. |
| pt-pt3-history-history-page-buildings | Hilbert Early Education Center | 2.00 | krillion | rare | Same building as in pt-25, where it is now rare; the sceptical read found it too well known to be the krillion. |
| pt-pt3-history-history-page-buildings | Gymnasium | 1.67 | deepcut | krillion | Takes the krillion from the Hilbert Early Education Center: lowest-scored remaining answer (final 1.67). |
| pt-22 | Young Democrats | 2.19 | deepcut | rare | Sceptical read: Young Democrats is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Young Republicans | 2.19 | deepcut | rare | Sceptical read: Young Republicans is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Jewish Student Union | 2.19 | deepcut | rare | Sceptical read: Jewish Student Union is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Latino Student Union | 1.78 | deepcut | rare | Sceptical read: Latino Student Union is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Spanish Club | 2.13 | deepcut | rare | Sceptical read: Spanish Club is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | French Club | 2.13 | deepcut | rare | Sceptical read: French Club is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Studio 72 | 1.88 | deepcut | rare | Sceptical read: Studio 72 is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Finance Club | 2.00 | deepcut | rare | Sceptical read: Finance Club is a club students know by name; deepcut was too rare for the open club list. |
| pt-22 | Women In Business | 2.05 | deepcut | rare | Sceptical read: Women In Business is a club students know by name; deepcut was too rare for the open club list. |
| pt-74 | Ruth's Chris Steakhouse | 2.00 | deepcut | rare | Sceptical read: Ruth's Chris Steakhouse is a name students know; deepcut was too rare for the restaurant list. |
| pt-74 | Church's Chicken | 1.13 | deepcut | rare | Sceptical read: Church's Chicken is a name students know; deepcut was too rare for the restaurant list. |
| pt-74 | Puccini's Pizza Pasta | 2.13 | deepcut | rare | Sceptical read: Puccini's Pizza Pasta is a name students know; deepcut was too rare for the restaurant list. |
| pt-74 | Poke Bros | 2.00 | deepcut | rare | Sceptical read: Poke Bros is a name students know; deepcut was too rare for the restaurant list. |

## Things to know

- Step 2 goes by the title printed in the directory. It cannot know that a Lower School teacher also coaches a varsity team unless the title says so, and it treats every Upper School teacher alike whatever they teach.
- Step 3 matches by name. 168 things are matched under more than one spelling, and all of them are listed in `report.json` under `entitiesWithSeveralNames`. A short name that means two different things is treated as one: "Penn" the Indiana high school and "Penn" the university share an average, and so do "Washington" the high school and "Washington" the Big Ten university. The effect is limited to one quarter of the final score. Some of the longer groups:
- AP Calculus AB = AP Calculus I = Calculus = Calculus AB
- AP French Language and Culture = French Language = French V AP
- AP Latin = Latin = Latin IV AP
- AP Precalculus = Pre-Calculus = Precalculus
- AP Spanish Language and Culture = Spanish Language = Spanish V AP
- AP United States Government and Politics = U.S. Government = U.S. Government and Political History
- AP World History = AP World History: Modern = World History: Modern
- Broad Ripple = Broad Ripple Park = Broad Ripple Village
- Two answers of the same question are never treated as the same thing, even when an alias connects them ("Boys Golf" and "Girls Golf").
- The five faculty display-name corrections (for example Camille Wiggins, without the middle initial) are in `src/bank/overlays/96-renames.json`. That file sets no tier. Both spellings count as the same person in step 2.
- The roster pack with current students' names is still left out by `src/bank/exclude.json` and was not rated.
- Nothing here re-rates an answer. The inputs are the three rating sets in `research/rarity/ratings/` and the workbook tiers recorded in `research/rarity/batches/`.

## Running it again

```
node src/bank/tools/faculty-roles.mjs           # only after the faculty directory file changed: rewrites src/bank/data/faculty-roles.json
node research/pt-specific/decide.mjs            # only after the votes or the rule changed: rewrites src/bank/data/disabled-questions.json
node research/rarity/scripts/set-tiers.mjs      # writes 95-rarity.json, the questions list in exclude.json, report.json and this file
npm run bank:build && npm run bank:check
node research/rarity/scripts/self-check.mjs     # checks the built bank against this report
```

The files of the earlier method are kept, unused, in `research/rarity/archive/old-method/`.
