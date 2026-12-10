# How rare is each answer

This report explains how every answer in the staged question bank got its tier, and lists the results you may want to look at. It is written by `research/rarity/scripts/set-tiers.mjs`; the full numbers for every answer are in `research/rarity/report.json`.

## How tiers are set

Every answer gets one number, its final score, and the tier follows from that number alone. The script makes no exceptions for particular answers and has no second pass that corrects the first. The few tiers changed by hand afterwards are kept in a separate file and listed under "Hand corrections".

**1. The answer's own score.** Three raters, one rating as a current student, one as the wider school community and one as a player with the timer running, each scored every answer from 1 (almost nobody would type this for this prompt) to 5 (what most students would type). If the answer was in your workbook, your tier is turned into a score (plankton 5, schooler 4, rare 2.5, deepcut 1.5, krillion 1) and counted as a fourth rater with the same weight as the others. The own score is the plain average of those three or four numbers. Your workbook tier is one voice among four: it pulls the result toward your ranking and no longer overrules the raters.

**2. The same thing in other questions.** A teacher, school, place or club that appears in several questions should not be common in one and unheard-of in the next. For every answer the script also works out the average of its own scores over every question it appears in. When it appears in three or more questions, the final score is three quarters its own score in this question and one quarter that overall average. In one or two questions, the final score is simply the own score. Two answers count as the same thing when they are the same kind of answer (person, school, place, and so on) and have the same name, or the name of one is an accepted alias of the other.

**3. From score to tier.** Final score 4.2 or more is plankton (10 points), 3.2 or more is schooler (30), 2.2 or more is rare (60), anything lower is deepcut (85). Three shape rules are then applied, always by moving the answers at the top of the list: a question with no plankton gets its highest-scoring answer promoted to plankton, a question with fewer than two plankton-or-schooler answers gets its next highest-scoring answer promoted to schooler, and a question with more plankton than the larger of 8 or 15% of its answers gets its lowest-scoring plankton demoted to schooler. Because only the top of the ordered list ever moves, an answer with a lower score never ends up with a more common tier than an answer with a higher score in the same question. The script checks this for every question and stops if it is ever false.

**4. The krillion (100 points).** One answer per question. It must come from the lowest-scoring quarter of the question (at least the three lowest; answers tied with the last of them are included), its own score must be 2.0 or less, its average over all its questions must be 2.5 or less (so a school or teacher who is well known elsewhere cannot be a krillion here), its name must have at least four characters, and in the donor question it must not be someone who is listed twice. Among the answers that pass, the one most raters named as their "gem" for the question wins; ties go to the lower final score, then to the answer that is not already a krillion in another question, then alphabetically. If no rater's gem passes, the lowest-scoring answer that passes is taken. Questions are handled in order of their id, and nothing may be the krillion of more than two questions.

**5. Questions that cannot be served.** A question is disabled when its best answer has a final score below 3.2, because then nobody has a common answer to give. It is also disabled when it has 10 or fewer answers and every one of them has an own score of 3 or more, because then every answer is well known and none can honestly be rare. A disabled question stays in its file and is listed in `src/bank/exclude.json` with its reason; the builder leaves it out and says so.

### Readings chosen where the method left room

- "Lowest quarter" is the number of answers divided by four, rounded up, and never fewer than three. Answers tied with the last one in that group are included, so the alphabet never decides who is a candidate.
- A question where no answer passes the krillion tests is served without a krillion. The live bank already has questions with none. Giving those questions a krillion would mean awarding 100 points for an answer that fails the tests above.
- The krillion counts as a deepcut for the "lower score never has a more common tier" check. It is chosen from the deepcut range by the raters' gem votes, so it is not always the single lowest-scoring answer.
- The overall average in step 2 uses every question that was rated, including the disabled ones.
- "Closed set" is read as any question with 10 or fewer answers. The bank has no field that marks a list as complete.
- The 15% plankton cap is rounded down. "Id order" is plain text order of the question ids.
- Disabled questions do not get a krillion and do not use up an answer's two krillion slots.
- A difference from your workbook tier is counted on the five-step ladder plankton, schooler, rare, deepcut, krillion.

## Tier distribution

Served questions only. 320 questions and 6771 answers are served; 5 questions are disabled.

| Category | Questions | Answers | plankton | schooler | rare | deepcut | krillion |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Academics | 51 | 1130 | 120 (10.6%) | 146 (12.9%) | 253 (22.4%) | 562 (49.7%) | 49 (4.3%) |
| Athletics | 98 | 1723 | 185 (10.7%) | 253 (14.7%) | 332 (19.3%) | 855 (49.6%) | 98 (5.7%) |
| Campus & Student Life | 46 | 1176 | 103 (8.8%) | 121 (10.3%) | 198 (16.8%) | 708 (60.2%) | 46 (3.9%) |
| Faculty & Staff | 26 | 362 | 34 (9.4%) | 83 (22.9%) | 97 (26.8%) | 125 (34.5%) | 23 (6.4%) |
| First Names | 24 | 455 | 48 (10.5%) | 65 (14.3%) | 77 (16.9%) | 241 (53.0%) | 24 (5.3%) |
| History & Legacy | 45 | 1479 | 68 (4.6%) | 72 (4.9%) | 113 (7.6%) | 1181 (79.9%) | 45 (3.0%) |
| Last Names | 30 | 446 | 54 (12.1%) | 81 (18.2%) | 76 (17.0%) | 206 (46.2%) | 29 (6.5%) |
| **All** | 320 | 6771 | 612 (9.0%) | 821 (12.1%) | 1146 (16.9%) | 3878 (57.3%) | 314 (4.6%) |

314 served questions have a krillion and 6 do not. 43 answers were moved by the shape rules of step 3 (listed at the end). 573 of the 3972 distinct people, schools, places and other things appear in three or more questions and were smoothed in step 2.

## Questions disabled and why

| Question id | Prompt | Category | Answers | Why | Its three best answers and their final scores |
| --- | --- | --- | --- | --- | --- |
| pt-pt2-alumni-alumni-books | Name a book written by a Park Tudor or Tudor Hall alum, according to the author's Wikipedia page. | History & Legacy | 28 | No answer is commonly known: the best one, "Saint George and the Dragon", scores 3.00 out of 5, below the 3.2 an answer needs to be a schooler. | Saint George and the Dragon 3.00; Paris Was Yesterday 2.33; An American in Paris 2.00 |
| pt-pt2-alumni-ferrell-bluiett-minor-and-overseas-clubs | Name a G League or overseas pro basketball club that Yogi Ferrell or Trevon Bluiett has played for. | Athletics | 12 | No answer is commonly known: the best one, "Panathinaikos", scores 3.00 out of 5, below the 3.2 an answer needs to be a schooler. | Panathinaikos 3.00; Westchester Knicks 3.00; Long Island Nets 2.67 |
| pt-pt3-faculty-admissions-and-development-staff | Name a member of Park Tudor's admissions or development staff. | Faculty & Staff | 10 | No answer is commonly known: the best one, "Janine Huber", scores 2.39 out of 5, below the 3.2 an answer needs to be a schooler. | Janine Huber 2.39; Abby Ford 2.34; Emily Groves 2.16 |
| pt-pt3-maxpreps-assistant-coaches | Name an assistant coach listed on a Park Tudor varsity team's MaxPreps staff page. | Athletics | 11 | No answer is commonly known: the best one, "Max Johnson", scores 3.00 out of 5, below the 3.2 an answer needs to be a schooler. | Max Johnson 3.00; Charlie Stewart 2.60; Dwayne Cobb 2.33 |
| pt-pt3-student-life-janet-flanner-visiting-artists | Name a person who has appeared in Park Tudor's Janet Flanner Visiting Artist Series since 2011. | Campus & Student Life | 40 | No answer is commonly known: the best one, "Anila Quayyum Agha", scores 2.00 out of 5, below the 3.2 an answer needs to be a schooler. | Anila Quayyum Agha 2.00; Sarah Urist Green 2.00; Sha Collier 2.00 |

These questions keep their tiers in the overlay, so removing one from the `questions` list in `src/bank/exclude.json` would serve it again. The next run of the tier script puts it back on the list for as long as the scores say the same thing.

## Questions served without a krillion

No answer of these questions passes the krillion tests of step 4. Their lowest-scoring answers are either not obscure enough here (own score above 2.0), well known in other questions (average everywhere above 2.5), or already the krillion of two other questions.

| Question id | Prompt | Answers | Its three lowest answers |
| --- | --- | --- | --- |
| pt-colleges-and-academics-sat-act-sections | Name a section of the SAT or the ACT. | 6 | Writing: own 2.33, everywhere 2.33; Reading and Writing: own 2.33, everywhere 2.33; Science: own 3.67, everywhere 4.33 |
| pt-park-tudor-deep-cuts-named-administrators-2026-27 | Name a Park Tudor staff member printed with a job title in the school's 2026-27 College Profile or its Private Music Study brochure. | 9 | Jennifer Gulino: own 1.00, everywhere 2.80; Heather Teets: own 1.00, everywhere 3.71; Lamonte Kuskye: own 1.67, everywhere 3.19 |
| pt-pt-faculty-last-name-ends-with-k | Name a Park Tudor faculty member whose last name ends with K. | 7 | Allison Flook: own 2.00, everywhere 1.23; Emily Schick: own 2.33, everywhere 1.99; Bill Langley-Bostick: own 2.00, everywhere 3.44 |
| pt-pt2-programs-numbers-graduation-required-courses | Name a course that Park Tudor names in its minimum graduation requirements. | 10 | World Civilizations II: own 2.00, everywhere 3.13; English IV: own 2.67, everywhere 3.33; English III: own 2.67, everywhere 3.46 |
| pt-pt3-faculty-department-chairs-and-division-directors | Name a Park Tudor academic department chair or the director of the Lower, Middle or Upper School. | 9 | Mary McGonagle: own 2.00, everywhere 3.03; Michelle VanderPlaats: own 2.33, everywhere 3.49; Kelin Mark: own 3.00, everywhere 3.52 |
| pt-pt3-faculty-upper-school-teachers | Name a Park Tudor Upper School teacher. | 42 | Emma DePrez: own 1.00, everywhere 2.57; Madilyn Wincek: own 1.67, everywhere 2.86; Rebecca Belu-Henss: own 1.67, everywhere 3.00 |

## Answers two or more tiers away from your workbook

2068 answers have a workbook tier. 15 of the served ones ended two or more tiers away from it: 15 became rarer and 0 became more common. "Own score" already includes the workbook tier as a fourth rater. "Average everywhere" is the answer's average over all its questions, with the number of questions in brackets.

| Question id | Answer | Workbook tier | New tier | Raters (student, community, timer) | Own score | Average everywhere (questions) | Final score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pt-1 | Tiffany Venturi | rare | krillion | 2, 1, 2 | 1.88 | 2.09 (5) | 1.93 |
| pt-2 | Bethanie Cosman | rare | krillion | 1, 2, 1 | 1.63 | 2.11 (7) | 1.75 |
| pt-3 | Lily Forrestal | rare | krillion | 2, 1, 2 | 1.88 | 2.13 (7) | 1.94 |
| pt-7 | Purdue Polytechnic Broad Ripple | schooler | deepcut | 2, 2, 1 | 2.25 | 1.96 (12) | 2.18 |
| pt-7 | Indiana School for the Deaf | schooler | deepcut | 1, 2, 1 | 2.00 | 1.72 (5) | 1.93 |
| pt-7 | Western Boone | rare | krillion | 1, 1, 1 | 1.38 | 1.38 (2) | 1.38 |
| pt-11 | Purdue Polytechnic Broad Ripple | schooler | deepcut | 2, 2, 1 | 2.25 | 1.96 (12) | 2.18 |
| pt-11 | Indiana School for the Deaf | schooler | krillion | 1, 2, 1 | 2.00 | 1.72 (5) | 1.93 |
| pt-13 | Warren Central | schooler | deepcut | 1, 1, 1 | 1.75 | 2.32 (9) | 1.89 |
| pt-14 | Brownsburg | schooler | deepcut | 1, 1, 2 | 2.00 | 2.44 (6) | 2.11 |
| pt-18 | Functions, Statistics and Trigonometry | rare | krillion | 2, 2, 1 | 1.88 | 1.88 (1) | 1.88 |
| pt-23 | Crew | rare | krillion | 2, 1, 1 | 1.63 | 1.31 (2) | 1.63 |
| pt-45 | Grace Perry | rare | krillion | 1, 2, 2 | 1.88 | 1.89 (5) | 1.88 |
| pt-66 | Tami | rare | krillion | 2, 1, 1 | 1.63 | 1.63 (1) | 1.63 |
| pt-73 | Indiana School for the Deaf | schooler | deepcut | 2, 1, 2 | 2.25 | 1.72 (5) | 2.12 |

## Every krillion

314 krillions. 34 were named as the gem by all three raters, 36 by two, 56 by one, and 188 are the lowest-scoring candidate because no rater's gem passed the tests. The highest own score of any krillion is 2.00.

| Question id | Prompt | Krillion | Raters (student, community, timer) | Workbook tier | Own score | Average everywhere (questions) | Final score | Gem votes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pt-1 | Name a Park Tudor English teacher. | Tiffany Venturi | 2, 1, 2 | rare | 1.88 | 2.09 (5) | 1.93 | 2 |
| pt-2 | Name a Park Tudor history teacher. | Bethanie Cosman | 1, 2, 1 | rare | 1.63 | 2.11 (7) | 1.75 | 1 |
| pt-3 | Name a Park Tudor math teacher. | Lily Forrestal | 2, 1, 2 | rare | 1.88 | 2.13 (7) | 1.94 | 1 |
| pt-4 | Name a Park Tudor music teacher. | Jennifer Hufford | 1, 1, 1 | deepcut | 1.13 | 1.12 (10) | 1.12 | 0 |
| pt-5 | Name a Park Tudor science teacher. | Wendy Sibbitt | 1, 1, 1 | deepcut | 1.13 | 1.50 (6) | 1.22 | 0 |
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
| pt-24 | Name a current Park Tudor coach. | Brooke McNary | 2, 1, 1 | none | 1.33 | 1.33 (1) | 1.33 | 0 |
| pt-25 | Name a Park Tudor building. | Tennis Center | 2, 1, 2 | none | 1.67 | 1.67 (1) | 1.67 | 0 |
| pt-26 | Name a Park Tudor donor. | Tao Properties LLC | 1, 1, 1 | krillion | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-27 | Name a Park Tudor school break or long weekend. | February 12 School Closure | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-28 | Name a Park Tudor employee who attended Park Tudor. | Cathy Chapelle | 1, 1, 1 | deepcut | 1.13 | 1.16 (8) | 1.13 | 0 |
| pt-29 | Name a Park Tudor faculty member whose first name starts with A. | April Thomas | 1, 1, 1 | deepcut | 1.13 | 1.05 (7) | 1.11 | 0 |
| pt-30 | Name a Park Tudor faculty member whose first name starts with B. | Beth Whitehead | 1, 1, 2 | deepcut | 1.38 | 1.37 (7) | 1.37 | 1 |
| pt-31 | Name a Park Tudor faculty member whose first name starts with C. | Carrie Bragg | 1, 1, 1 | deepcut | 1.13 | 1.12 (6) | 1.12 | 0 |
| pt-32 | Name a Park Tudor faculty member whose first name starts with E. | Emma Kirby | 1, 2, 1 | krillion | 1.25 | 1.04 (6) | 1.20 | 2 |
| pt-33 | Name a Park Tudor faculty member whose first name starts with J. | Jacqueline Rosen | 1, 1, 1 | deepcut | 1.13 | 1.08 (6) | 1.11 | 0 |
| pt-34 | Name a Park Tudor faculty member whose first name starts with K. | Katy Gentry McCord | 1, 1, 1 | krillion | 1.00 | 1.08 (8) | 1.02 | 0 |
| pt-35 | Name a Park Tudor faculty member whose first name starts with L. | Lori Colcord | 1, 1, 1 | krillion | 1.00 | 1.22 (6) | 1.06 | 1 |
| pt-36 | Name a Park Tudor faculty member whose first name starts with M. | Makenzie Cerny | 1, 1, 1 | krillion | 1.00 | 1.00 (6) | 1.00 | 1 |
| pt-37 | Name a Park Tudor faculty member whose first name starts with S. | Sara South | 1, 1, 1 | deepcut | 1.13 | 1.23 (5) | 1.15 | 1 |
| pt-38 | Name a Park Tudor faculty member whose first name starts with T. | Tom McTamney | 1, 1, 1 | deepcut | 1.13 | 1.33 (6) | 1.18 | 1 |
| pt-39 | Name a Park Tudor faculty member whose last name starts with B. | Kate Broadbent | 1, 1, 1 | deepcut | 1.13 | 1.35 (6) | 1.18 | 1 |
| pt-40 | Name a Park Tudor faculty member whose last name starts with C. | Makenzie Cerny | 1, 1, 1 | krillion | 1.00 | 1.00 (6) | 1.00 | 0 |
| pt-41 | Name a Park Tudor faculty member whose last name starts with D. | Rachel Dabertin | 1, 1, 1 | deepcut | 1.13 | 1.09 (4) | 1.12 | 0 |
| pt-42 | Name a Park Tudor faculty member whose last name starts with F. | Allison Flook | 1, 1, 1 | krillion | 1.00 | 1.23 (7) | 1.06 | 1 |
| pt-43 | Name a Park Tudor faculty member whose last name starts with K. | Emma Kirby | 1, 1, 1 | krillion | 1.00 | 1.04 (6) | 1.01 | 1 |
| pt-44 | Name a Park Tudor faculty member whose last name starts with M. | Katy Gentry McCord | 1, 1, 1 | krillion | 1.00 | 1.08 (8) | 1.02 | 0 |
| pt-45 | Name a Park Tudor faculty member whose last name starts with P. | Grace Perry | 1, 2, 2 | rare | 1.88 | 1.89 (5) | 1.88 | 1 |
| pt-46 | Name a Park Tudor faculty member whose last name starts with R. | Jacqueline Rosen | 1, 1, 1 | deepcut | 1.13 | 1.08 (6) | 1.11 | 0 |
| pt-47 | Name a Park Tudor faculty member whose last name starts with S. | Jessica Spiars | 1, 1, 1 | deepcut | 1.13 | 1.14 (7) | 1.13 | 0 |
| pt-48 | Name a Park Tudor faculty member whose last name starts with W. | Ariana Wiggins | 1, 1, 1 | deepcut | 1.13 | 1.08 (6) | 1.11 | 0 |
| pt-49 | Name a Park Tudor faculty member whose first name ends with A. | Ariana Wiggins | 1, 1, 1 | deepcut | 1.13 | 1.08 (6) | 1.11 | 0 |
| pt-50 | Name a Park Tudor faculty member whose first name ends with E. | Leslie Trtan | 1, 1, 1 | deepcut | 1.13 | 1.09 (4) | 1.12 | 0 |
| pt-51 | Name a Park Tudor faculty member whose first name ends with H. | Hannah Wright | 1, 1, 1 | deepcut | 1.13 | 1.14 (5) | 1.13 | 0 |
| pt-52 | Name a Park Tudor faculty member whose first name ends with I. | Lori Colcord | 1, 1, 1 | krillion | 1.00 | 1.22 (6) | 1.06 | 1 |
| pt-53 | Name a Park Tudor faculty member whose first name ends with L. | April Thomas | 1, 1, 1 | deepcut | 1.13 | 1.05 (7) | 1.11 | 0 |
| pt-54 | Name a Park Tudor faculty member whose first name ends with N. | Allison Flook | 1, 1, 1 | krillion | 1.00 | 1.23 (7) | 1.06 | 1 |
| pt-55 | Name a Park Tudor faculty member whose first name ends with R. | Heather Hohlt | 1, 1, 1 | deepcut | 1.13 | 1.05 (5) | 1.11 | 0 |
| pt-56 | Name a Park Tudor faculty member whose first name ends with Y. | Kelly Norton | 1, 1, 1 | deepcut | 1.13 | 1.06 (6) | 1.11 | 0 |
| pt-57 | Name a Park Tudor faculty member whose last name ends with D. | Jennifer Hufford | 1, 1, 1 | deepcut | 1.13 | 1.12 (10) | 1.12 | 0 |
| pt-58 | Name a Park Tudor faculty member whose last name ends with E. | Amber Chance | 1, 1, 1 | deepcut | 1.13 | 1.13 (4) | 1.13 | 0 |
| pt-59 | Name a Park Tudor faculty member whose last name ends with H. | Jacqueline Fish | 1, 1, 1 | deepcut | 1.13 | 1.11 (7) | 1.12 | 0 |
| pt-60 | Name a Park Tudor faculty member whose last name ends with N. | Kelly Norton | 1, 1, 1 | deepcut | 1.13 | 1.06 (6) | 1.11 | 0 |
| pt-61 | Name a Park Tudor faculty member whose last name ends with R. | Michael Webster | 2, 1, 1 | deepcut | 1.38 | 1.29 (6) | 1.35 | 1 |
| pt-62 | Name a Park Tudor faculty member whose last name ends with S. | Blair Richards | 1, 1, 1 | deepcut | 1.13 | 1.38 (5) | 1.19 | 1 |
| pt-63 | Name a Park Tudor faculty member whose last name ends with T. | Heather Hohlt | 1, 1, 1 | deepcut | 1.13 | 1.05 (5) | 1.11 | 0 |
| pt-64 | Name a Park Tudor faculty member whose last name ends with Y. | Kathy Knisely | 1, 1, 1 | deepcut | 1.13 | 1.08 (6) | 1.11 | 0 |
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
| pt-77 | Name a Park Tudor faculty member whose last name starts with L. | Phil Lashley | 1, 1, 1 | deepcut | 1.13 | 1.57 (5) | 1.24 | 0 |
| pt-78 | Name a Park Tudor faculty member whose last name ends with A. | Sheila Bilimoria | 2, 2, 1 | deepcut | 1.63 | 1.33 (5) | 1.55 | 2 |
| pt-79 | Name a Park Tudor faculty member whose last name ends with L. | Martha Zetzl | 2, 1, 1 | deepcut | 1.38 | 1.24 (4) | 1.34 | 1 |
| pt-colleges-and-academics-ap-courses | Name an AP course offered by the College Board. | AP Comparative Government and Politics | 1, 2, 1 | none | 1.33 | 1.33 (1) | 1.33 | 2 |
| pt-colleges-and-academics-ap-world-language-exams | Name a language with its own AP course. | Italian | 1, 2, 1 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-colleges-and-academics-branches-of-natural-science | Name a branch of natural science. | Mycology | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 2 |
| pt-colleges-and-academics-colleges-in-indiana | Name a college or university in Indiana. | American College of Education | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-colleges-and-academics-colleges-in-indianapolis | Name a college or university with a campus in Indianapolis. | Bishop Simon Bruté College Seminary | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-colleges-and-academics-high-school-math-courses | Name a course in the standard American high school math sequence. | Multivariable calculus | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-colleges-and-academics-ivy-league-schools | Name an Ivy League school. | Dartmouth College | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-colleges-and-academics-nobel-prize-categories | Name a Nobel Prize category. | Economic Sciences | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-colleges-and-academics-pt-ap-exams-2026 | Name an AP exam subject Park Tudor students took in 2026. | Music Theory | 1, 1, 1 | none | 1.00 | 1.70 (4) | 1.17 | 2 |
| pt-colleges-and-academics-pt-college-matriculation-2022-2026 | Name a college a Park Tudor graduate from the classes of 2022 through 2026 enrolled at. | American Musical and Dramatic Academy | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-colleges-and-academics-pt-most-popular-colleges-2022-2026 | Name a college that three or more Park Tudor graduates from the classes of 2022 through 2026 attended. | Savannah College of Art and Design | 1, 1, 1 | none | 1.00 | 1.42 (4) | 1.10 | 1 |
| pt-indiana-history-people-actors-and-entertainers-from-indianapolis | Name an actor or entertainer from Indianapolis. | Abraham Benrubi | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-athletes-from-indianapolis | Name an athlete or sports figure from Indianapolis. | Alan Henderson | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-companies-headquartered-indianapolis-area | Name a company headquartered in Indianapolis or Carmel. | Applied Instruments | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-counties-bordering-marion-county | Name a county that borders Marion County. | Shelby County | 2, 2, 1 | none | 1.67 | 1.33 (2) | 1.67 | 3 |
| pt-indiana-history-people-indiana-governors-since-1970 | Name a governor of Indiana who has served since 1970. | Edgar Whitcomb | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-indiana-state-symbols | Name an official Indiana state symbol. | American Sign Language | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-indianapolis-institutions-founded-before-1950 | Name an Indianapolis institution founded before 1950 that still exists today. | Bethel A.M.E. Church | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-indianapolis-mayors-since-1960 | Name a mayor of Indianapolis who has served since 1960. | Albert H. Losche | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-indianapolis-sister-cities | Name a sister city of Indianapolis. | Campinas, Brazil | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-lilly-family-and-company-leaders | Name a Lilly family member or a president or CEO of Eli Lilly and Company. | Eugene N. Beesley | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-marion-county-cities-and-towns | Name a city or town in Marion County other than Indianapolis. | Clermont | 1, 1, 1 | none | 1.00 | 1.06 (2) | 1.00 | 0 |
| pt-indiana-history-people-monument-circle-landmarks | Name a building, monument or statue on Monument Circle. | Statue of George Rogers Clark | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-musicians-from-indianapolis | Name a musician or band from Indianapolis. | Albert Von Tilzer | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-history-people-presidents-and-vice-presidents-indiana | Name a U.S. president or vice president who lived in Indiana. | Thomas R. Marshall | 1, 2, 1 | none | 1.33 | 1.33 (1) | 1.33 | 1 |
| pt-indiana-history-people-war-memorial-plaza-landmarks | Name a memorial, monument, park, fountain or sculpture in the Indiana World War Memorial Plaza Historic District. | Colfax Memorial | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-indiana-history-people-writers-and-journalists-from-indianapolis | Name a writer or journalist from Indianapolis. | Alice Wong | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-archdiocese-indianapolis-catholic-high-schools | Name a Catholic high school in the Archdiocese of Indianapolis. | Father Michael Shawe Memorial High School | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-ihsaa-2a-boys-basketball-champions | Name a school that has won the IHSAA Class 2A boys basketball state title. | Alexandria | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-ihsaa-4a-boys-basketball-champions | Name a school that has won the IHSAA Class 4A boys basketball state title. | East Chicago Central | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-ihsaa-sanctioned-sports | Name a sport sanctioned by the IHSAA. | Gymnastics | 1, 2, 1 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-indiana-hs-sports-ihsaa-state-finals-venues | Name a venue that hosts an IHSAA state finals. | Battle Ground Golf Club | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-indiana-crossroads-conference-mascots | Name the mascot of a school that is or has been in the Indiana Crossroads Conference. | Cadets | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 1 |
| pt-indiana-hs-sports-indiana-crossroads-conference-members | Name a school that is or has been a member of the Indiana Crossroads Conference. | Lapel | 2, 1, 1 | none | 1.33 | 1.63 (5) | 1.41 | 1 |
| pt-indiana-hs-sports-indiana-miss-basketball-winners | Name an Indiana Miss Basketball winner. | Abby Conklin | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-indiana-mr-basketball-winners | Name an Indiana Mr. Basketball winner. | A.J. Ratliff | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-marion-county-high-schools | Name a high school in Marion County. | BELIEVE Circle City High School | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-mic-mascots | Name the mascot of a current member of the Metropolitan Interscholastic Conference (MIC). | Red Devils | 1, 3, 2 | none | 2.00 | 2.00 (1) | 2.00 | 2 |
| pt-indiana-hs-sports-mic-members | Name a school that is or has been a member of the Metropolitan Interscholastic Conference (MIC). | Terre Haute South | 1, 1, 1 | none | 1.00 | 1.11 (3) | 1.03 | 3 |
| pt-indiana-hs-sports-mr-basketball-high-schools | Name a high school that has produced an Indiana Mr. Basketball. | Connersville | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indiana-hs-sports-paac-mascots | Name the mascot of a school in the Pioneer Conference (PAAC), Park Tudor's athletic conference. | Achaeans | 2, 2, 1 | none | 1.67 | 1.67 (1) | 1.67 | 3 |
| pt-indy-places-hamilton-county-cities-towns | Name an incorporated city or town in Hamilton County. | Cicero | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-indy-places-hamilton-county-townships | Name a Hamilton County township. | Adams Township | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indiana-state-parks | Name an Indiana state park. | Charlestown State Park | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indianapolis-annual-events | Name an annual event or festival held in the Indianapolis area. | Butter Fine Art Fair | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indianapolis-area-malls | Name a shopping mall in the Indianapolis area, open or closed. | Lafayette Square Mall | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-indy-places-indianapolis-area-museums | Name a museum in the Indianapolis area. | Antique Fan Museum | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indianapolis-area-venues | Name a stadium, arena, theater or concert venue in the Indianapolis area. | Athenæum | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indianapolis-cultural-districts | Name an official Indianapolis cultural district. | 10 East Arts | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indianapolis-metro-counties | Name a county in the Indianapolis metropolitan area. | Shelby County | 1, 1, 1 | none | 1.00 | 1.33 (2) | 1.00 | 1 |
| pt-indy-places-indianapolis-monuments-memorials | Name a monument or memorial in Indianapolis. | Cenotaph Square | 1, 1, 1 | none | 1.00 | 1.33 (2) | 1.00 | 0 |
| pt-indy-places-indianapolis-neighborhood-areas | Name one of the 99 city-designated neighborhood areas of Indianapolis. | Acton | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-indy-places-indianapolis-parks | Name a park in Indianapolis. | "The Heart" of Cummins Green | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-indianapolis-trails-greenways | Name a trail or greenway in Indianapolis. | Blickman Educational Trail Park | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-indy-places-marion-county-major-highways | Name an interstate, U.S. route or state road that runs through Marion County. | State Road 134 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-places-marion-county-townships | Name a Marion County township. | Decatur Township | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 3 |
| pt-indy-places-white-river-state-park-sites | Name an attraction or site in White River State Park. | Indiana Cross Country Arena | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-indy-pro-college-sports-big-ten-schools | Name a school that is a full member of the Big Ten Conference as of the 2026-27 school year. | Rutgers | 1, 1, 2 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-indy-pro-college-sports-butler-iu-purdue-nba-draft-2008-2024 | Name a Butler, Indiana, or Purdue player picked in the NBA draft from 2008 through 2024. | AJ Hammons | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-colts-first-round-picks-1998-2026 | Name a player the Colts drafted in the first round from 1998 through 2026. | Anthony Castonzo | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-colts-head-coaches-indianapolis-era | Name a head coach of the Indianapolis Colts since the team moved to Indianapolis in 1984. | Frank Kush | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-colts-ring-of-honor | Name a member of the Indianapolis Colts Ring of Honor. | Bill Brooks | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-colts-roster-2026 | Name a player on the Indianapolis Colts active roster or injured reserve as of December 9, 2026. | A. J. Haulcy | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-colts-starting-quarterbacks-2000-2025 | Name a quarterback who started a regular-season game for the Colts from the 2000 season through the 2025 season. | Brian Hoyer | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-fever-head-coaches | Name a head coach in Indiana Fever history. | Anne Donovan | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-fever-roster-2026 | Name a player on the Indiana Fever roster at the end of the 2026 season. | Bree Hall | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-indiana-division-i-colleges | Name a college in Indiana that plays NCAA Division I sports as of the 2026-27 school year. | Evansville | 2, 2, 2 | none | 2.00 | 1.60 (5) | 1.90 | 1 |
| pt-indy-pro-college-sports-indianapolis-sports-venues | Name a sports venue in the Indianapolis area, past or present. | Brickyard Crossing | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-indy-500-winners-since-2000 | Name a driver who has won the Indianapolis 500 since 2000. | Buddy Rice | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-pacers-fever-colts-retired-numbers | Name a person whose number has been retired by the Pacers, the Fever, or the Colts. | Art Donovan | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-pacers-head-coaches | Name a head coach in Indiana Pacers history. | Bob Hill | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-pacers-roster-2026-27 | Name a player on the Indiana Pacers roster as of December 6, 2026. | Jalen Slawson | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-indy-pro-college-sports-pacers-top-20-scorers | Name one of the 20 leading regular-season scorers in Indiana Pacers history through the 2025-26 season. | Billy Keller | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-indy-pro-college-sports-pro-teams-in-indiana | Name a current professional sports team based in Indiana, major or minor league. | Evansville Otters | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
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
| pt-pt-athletics-pt-alumni-pro-teams | Name a pro sports team that a Park Tudor alum has played for or signed with. | Salt Lake City Stars | 1, 1, 1 | none | 1.00 | 1.67 (2) | 1.00 | 0 |
| pt-pt-athletics-pt-former-head-coaches | Name a former Park Tudor varsity head coach. | Bill Burgman | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt-faculty-director-in-job-title | Name a Park Tudor employee with "Director" in their job title. | Rachel Dabertin | 1, 1, 1 | none | 1.00 | 1.09 (4) | 1.02 | 0 |
| pt-pt-faculty-last-name-starts-with-g | Name a Park Tudor faculty member whose last name starts with G. | Emily Groves | 2, 2, 2 | none | 2.00 | 1.64 (9) | 1.91 | 1 |
| pt-pt-history-milestone-years | Name a year when Park Tudor or one of its predecessor schools was founded, renamed, moved, or merged. | 1928 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt-history-notable-alumni | Name a notable Park Tudor alum (Tudor Hall and Park School alumni count). | Bertina Foltz | 1, 1, 1 | none | 1.00 | 1.00 (3) | 1.00 | 0 |
| pt-pt-local-north-side-closed-restaurants | Name a restaurant on the north side of Indianapolis that has closed since 2022. | Root & Bone | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 1 |
| pt-pt-local-north-side-neighborhoods | Name a neighborhood on the north side of Indianapolis. | Ravenswood | 1, 2, 2 | none | 1.67 | 1.83 (2) | 1.67 | 2 |
| pt-pt-local-parks-within-5-miles | Name a park within 5 miles of Park Tudor. | Arsenal Park | 1, 1, 1 | none | 1.00 | 1.33 (2) | 1.00 | 0 |
| pt-pt-opponents-baseball-wins-2026 | Name a school the Park Tudor baseball team beat in the 2026 season. | Wapahani | 1, 1, 1 | none | 1.00 | 1.06 (2) | 1.00 | 0 |
| pt-pt-opponents-boys-basketball-wins-2025-26 | Name a school the Park Tudor boys basketball team beat in the 2025-26 season. | Indian Creek | 1, 1, 1 | none | 1.00 | 1.19 (2) | 1.00 | 0 |
| pt-pt-opponents-boys-golf-opponents | Name a school Park Tudor faces in boys golf. | Arsenal Tech | 1, 1, 1 | none | 1.00 | 2.13 (12) | 1.28 | 1 |
| pt-pt-opponents-boys-lacrosse-wins-2026 | Name a school the Park Tudor boys lacrosse team beat in the 2026 season. | Argos | 1, 1, 1 | none | 1.00 | 1.06 (2) | 1.00 | 0 |
| pt-pt-opponents-football-sectional | Name a school in Park Tudor's football sectional in 2025 or 2026. | Triton Central | 2, 2, 1 | none | 1.67 | 1.64 (4) | 1.66 | 2 |
| pt-pt-opponents-swimming-sectional | Name a school in Park Tudor's swimming and diving sectional. | Decatur Central | 1, 1, 1 | none | 1.00 | 1.26 (4) | 1.07 | 0 |
| pt-pt-student-life-pt-annual-events-and-traditions | Name an annual Park Tudor event or tradition that is not a break or day off. | Fall Family Festival | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 1 |
| pt-pt-student-life-pt-building-years | Name a year in which a current Park Tudor campus building was built. | 1976 | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt2-alumni-alumni-born-1980-or-later | Name a Park Tudor alum born in 1980 or later who has a Wikipedia article. | Melanie Wood | 1, 1, 1 | none | 1.00 | 1.75 (4) | 1.19 | 2 |
| pt-pt2-alumni-alumni-colleges | Name a college or university that a notable Park Tudor alum attended (Tudor Hall and Park School alumni count). | Davidson College | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-alumni-led-organizations | Name a team, company, school or arts group that a Park Tudor alum has founded, owned or led as its top officer (Tudor Hall and Park School alumni count). | Bowen McCauley Dance Company | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-alumni-major-honors | Name an award, prize or honor that a Park Tudor alum has won, according to their Wikipedia page (Tudor Hall and Park School alumni count). | Alan T. Waterman Award | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-alumni-screen-credits | Name a film or TV series that a Park Tudor alum directed, produced, created, acted in or judged, according to their Wikipedia page. | 13 Dead Men | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-arts-and-entertainment-alumni | Name a Park Tudor alum known as a writer, performer, musician, filmmaker, artist or fashion figure (Tudor Hall, Park School and Brooks School alumni count). | Ayun Halliday | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-division-i-athletes | Name a Park Tudor alum from the class of 2017 or earlier who played or signed to play a varsity sport at a Division I university, according to Wikipedia. | Brandon Tiassum | 1, 2, 1 | none | 1.33 | 1.17 (2) | 1.33 | 1 |
| pt-pt2-alumni-division-i-colleges | Name a university where a Park Tudor alum has played or signed to play a Division I sport, according to Wikipedia. | Western Michigan University | 2, 2, 1 | none | 1.67 | 1.33 (5) | 1.58 | 1 |
| pt-pt2-alumni-ed-carpenter-racing-teams | Name a racing team that Park Tudor alum Ed Carpenter has driven for in IndyCar or Indy Lights. | PDM Racing | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-micah-johnson-teams | Name a major or minor league baseball team that Park Tudor alum Micah Johnson played for. | Arizona League White Sox | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-midwxst-releases | Name an album, EP, mixtape or song by Midwxst, the rapper who went to Park Tudor, that is named on his Wikipedia page. | Archangel | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 1 |
| pt-pt2-alumni-ruth-lilly-colleges | Name a college or university that Tudor Hall alumna Ruth Lilly supported with her philanthropy, according to her Wikipedia page. | Tufts University | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-alumni-scholars-leaders-alumni | Name a Park Tudor alum known in science, medicine, scholarship, architecture, business, politics or philanthropy (Tudor Hall and Park School alumni count). | Allison Brashear | 1, 1, 1 | none | 1.00 | 1.17 (2) | 1.00 | 0 |
| pt-pt2-alumni-sports-figures-alumni | Name a Park Tudor alum who became a pro athlete, a pro sports broadcaster, or an owner or top executive of a pro team (Park School alumni count). | Neil Funk | 1, 1, 1 | none | 1.00 | 1.22 (3) | 1.06 | 2 |
| pt-pt2-alumni-tudor-hall-alumnae | Name a notable woman who attended Tudor Hall School for Girls before it merged with Park School in 1970. | Gertrude Sawyer | 1, 1, 1 | none | 1.00 | 1.00 (2) | 1.00 | 0 |
| pt-pt2-arts-publications-arts-events-2022-2026 | Name a concert, show or other arts event that Park Tudor students or the fine arts program took part in between 2022 and 2026. | Applied Music at The Cabaret | 2, 2, 1 | none | 1.67 | 1.67 (1) | 1.67 | 2 |
| pt-pt2-arts-publications-school-publications | Name a publication put out by Park Tudor, its students or its predecessor schools, past or present. | PT2020 | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-arts-publications-student-stage-productions | Name a play or musical that Park Tudor Upper School or Middle School students have staged since 2011. | You Can't Take It with You | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 1 |
| pt-pt2-arts-publications-summer-stock-stage-shows | Name a musical that Summer Stock Stage, the teen summer theatre company co-founded by a Park Tudor alum, performed at Park Tudor. | Urinetown | 1, 1, 2 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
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
| pt-pt2-clubs-competitions-brain-game-champions-1988-2015 | Name a school that won the Brain Game championship between 1988 and 2015. | Southport | 1, 1, 2 | none | 1.33 | 1.41 (9) | 1.35 | 1 |
| pt-pt2-clubs-competitions-dnd-fifth-edition-classes | Name a character class in fifth-edition Dungeons & Dragons. | Artificer | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 3 |
| pt-pt2-clubs-competitions-indiana-state-speech-debate-events | Name an event contested at the Indiana state speech or debate tournament. | Broadcasting | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 2 |
| pt-pt2-clubs-competitions-midwest-prep-hockey-league-schools | Name a school that has been a member or champion of the Midwest Prep Hockey League, which Park Tudor joined as one of its six original members in 2000. | Bishop's College School | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-clubs-competitions-national-science-bowl-categories | Name a subject category that is or once was used in the National Science Bowl. | Energy | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-pt2-clubs-competitions-pt-non-ihsaa-competition-honors | Name a competition outside IHSAA sports in which Park Tudor or a Park Tudor student has won a title or top award, or reached the state tournament. | National Catapult Contest | 1, 1, 2 | none | 1.33 | 1.33 (1) | 1.33 | 3 |
| pt-pt2-clubs-competitions-science-olympiad-division-c-events-2027 | Name a high school (Division C) Science Olympiad event for the 2027 season. | Boomilever | 2, 2, 2 | none | 2.00 | 2.00 (1) | 2.00 | 3 |
| pt-pt2-clubs-competitions-un-specialized-agencies | Name a specialized agency of the United Nations. | International Civil Aviation Organization | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-clubs-competitions-world-chess-champions | Name an undisputed or classical World Chess Champion. | Emanuel Lasker | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-catapult-contest-media | Name a TV programme, magazine or newspaper that covered the National Catapult Contest, which began at Park School in 1966. | Britannica Review of Foreign Language Education | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-former-campus-sites | Name a street, estate or building where Park Tudor or one of its predecessor schools has been located. | Blossom Heath | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-foster-hall-and-orchard-people | Name a person in the history of Foster Hall or of the Lilly orchard land that became Park Tudor's campus. | Fletcher Hodges Jr. | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-foster-hall-features | Name an architectural or landscape feature of Foster Hall and its original grounds that is described in the building's National Register nomination. | Brick entrance piers | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
| pt-pt2-history-deep-fredonia-allen-institutions | Name a school, club or building in the life story of Fredonia Allen, the founder of Tudor Hall. | Allen Apartments | 1, 1, 1 | none | 1.00 | 1.00 (1) | 1.00 | 0 |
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
| pt-pt3-faculty-art-theatre-dance-staff | Name a Park Tudor teacher or director of visual art, theatre or dance. | Tracey Petrov | 1, 2, 1 | none | 1.33 | 2.08 (5) | 1.52 | 0 |
| pt-pt3-faculty-assistant-and-associate-directors | Name a Park Tudor employee whose job title says Assistant Director, Associate Director, Assistant Athletic Director or Assistant Head of School. | Beth Whitehead | 1, 1, 1 | none | 1.00 | 1.37 (7) | 1.09 | 0 |
| pt-pt3-faculty-coordinators-and-managers | Name a Park Tudor employee with "Coordinator" or "Manager" in their job title. | Michael Webster | 2, 1, 1 | none | 1.33 | 1.29 (6) | 1.32 | 0 |
| pt-pt3-faculty-counselors-and-psychologists | Name a member of Park Tudor's college counseling staff or a school counselor or psychologist. | Lisa Picha | 1, 2, 1 | none | 1.33 | 1.32 (6) | 1.33 | 0 |
| pt-pt3-faculty-emily-or-jennifer | Name a Park Tudor faculty or staff member whose first name is Emily or Jennifer. | Emily Groves | 2, 2, 1 | none | 1.67 | 1.64 (9) | 1.66 | 1 |
| pt-pt3-faculty-employees-who-coach | Name a current Park Tudor faculty or staff member who is also a coach or a past Booster Club Coach of the Year. | Tami Roth | 2, 1, 2 | none | 1.67 | 2.15 (8) | 1.79 | 2 |
| pt-pt3-faculty-first-name-double-letter | Name a Park Tudor faculty member whose first name has a double letter. | Shannon Chapman | 1, 1, 1 | none | 1.00 | 1.08 (6) | 1.02 | 0 |
| pt-pt3-faculty-first-name-eight-letters-or-more | Name a Park Tudor faculty member whose first name has eight or more letters. | Eva-Maria Lemon | 2, 1, 1 | none | 1.33 | 1.28 (6) | 1.32 | 1 |
| pt-pt3-faculty-first-name-three-letters-or-fewer | Name a Park Tudor faculty member whose first name has three letters or fewer. | Tom McTamney | 2, 1, 1 | none | 1.33 | 1.33 (6) | 1.33 | 1 |
| pt-pt3-faculty-grades-1-5-classroom-teachers | Name a Park Tudor classroom teacher in grades 1 through 5. | Lili Helmuth | 1, 1, 2 | none | 1.33 | 1.76 (6) | 1.44 | 1 |
| pt-pt3-faculty-hyphenated-or-two-word-names | Name a Park Tudor faculty member with a hyphenated first name, a hyphenated last name or a two-word last name. | Eva-Maria Lemon | 2, 1, 1 | none | 1.33 | 1.28 (6) | 1.32 | 1 |
| pt-pt3-faculty-instructional-assistants | Name a Park Tudor instructional assistant. | Shannon Chapman | 1, 1, 1 | none | 1.00 | 1.08 (6) | 1.02 | 0 |
| pt-pt3-faculty-kindergarten-teachers | Name a Park Tudor junior kindergarten or senior kindergarten teacher. | Chloe English | 2, 2, 2 | none | 2.00 | 1.49 (6) | 1.87 | 3 |
| pt-pt3-faculty-last-name-double-letter | Name a Park Tudor faculty member whose last name has a double letter. | Carrie Bragg | 1, 1, 1 | none | 1.00 | 1.12 (6) | 1.03 | 0 |
| pt-pt3-faculty-last-name-four-letters-or-fewer | Name a Park Tudor faculty member whose last name has four letters or fewer. | Krista Fox | 2, 2, 2 | none | 2.00 | 1.46 (6) | 1.86 | 2 |
| pt-pt3-faculty-last-name-starts-with-h | Name a Park Tudor faculty member whose last name starts with H. | Tami Hunt | 1, 1, 1 | none | 1.00 | 1.34 (6) | 1.09 | 0 |
| pt-pt3-faculty-last-name-starts-with-vowel | Name a Park Tudor faculty member whose last name begins with a vowel. | Colin Oakley | 1, 2, 1 | none | 1.33 | 1.29 (6) | 1.32 | 1 |
| pt-pt3-faculty-last-name-ten-letters-or-more | Name a Park Tudor faculty member whose last name has ten or more letters. | Carrie Blankenbaker | 1, 2, 2 | none | 1.67 | 1.65 (7) | 1.66 | 2 |
| pt-pt3-faculty-lower-school-staff-not-assistants | Name a Park Tudor employee with "Lower School" in their job title who is not an instructional assistant. | Mallory Jurkash | 1, 2, 2 | none | 1.67 | 1.28 (6) | 1.57 | 1 |
| pt-pt3-faculty-middle-school-staff-not-teachers | Name a Park Tudor employee with "Middle School" in their job title who is not listed as a teacher. | Sara Rogers | 2, 2, 1 | none | 1.67 | 2.18 (6) | 1.80 | 0 |
| pt-pt3-faculty-middle-school-teachers | Name a Park Tudor Middle School teacher. | Ivone Razzino | 2, 2, 2 | none | 2.00 | 1.93 (5) | 1.98 | 2 |
| pt-pt3-faculty-private-lesson-faculty | Name a Park Tudor private-lesson or adjunct music or dance instructor. | Colin Oakley | 1, 2, 2 | none | 1.67 | 1.29 (6) | 1.57 | 1 |
| pt-pt3-faculty-same-initials | Name a Park Tudor faculty member whose first name and last name begin with the same letter. | Kathy Knisely | 1, 1, 1 | none | 1.00 | 1.08 (6) | 1.02 | 0 |
| pt-pt3-faculty-school-administration-page | Name a member of Park Tudor's senior administration as listed on the school's School Administration page. | Abby Ford | 1, 1, 1 | none | 1.00 | 1.35 (9) | 1.09 | 0 |
| pt-pt3-faculty-shared-surnames | Name a surname shared by at least two Park Tudor faculty or staff members. | Salatich | 1, 2, 2 | none | 1.67 | 1.67 (1) | 1.67 | 2 |
| pt-pt3-faculty-specialists-and-officers | Name a Park Tudor employee with "Specialist" or "Officer" in their job title. | Morgan Johnson | 2, 1, 1 | none | 1.33 | 1.33 (5) | 1.33 | 0 |
| pt-pt3-faculty-technology-staff | Name a member of Park Tudor's technology staff or its computer science teacher. | Mallory Jurkash | 1, 2, 2 | none | 1.67 | 1.28 (6) | 1.57 | 1 |
| pt-pt3-faculty-wellness-and-athletics-staff | Name a Park Tudor health and wellness teacher or athletics administrator. | Ann Kizer | 2, 2, 1 | none | 1.67 | 2.42 (10) | 1.85 | 1 |
| pt-pt3-faculty-world-language-teachers | Name a Park Tudor world language teacher in any division. | Blair Richards | 1, 2, 2 | none | 1.67 | 1.38 (5) | 1.60 | 1 |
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
| pt-43 | William Kelleher | 3.99 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-49 | Inga Kahre | 3.65 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-77 | Bill Langley-Bostick | 4.05 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-77 | Ahrod Lloyd | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-79 | Nathan Uhl | 4.11 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-indiana-history-people-indianapolis-sister-cities | Cologne, Germany | 4.00 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-indiana-history-people-indianapolis-sister-cities | Monza, Italy | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-indiana-history-people-monument-circle-landmarks | Christ Church Cathedral | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-indiana-hs-sports-ihsaa-2a-boys-basketball-champions | Speedway | 2.86 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-indy-pro-college-sports-fever-head-coaches | Christie Sides | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-park-tudor-deep-cuts-state-final-opponents | Fort Wayne Canterbury | 4.00 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-park-tudor-deep-cuts-state-final-opponents | Lafayette Central Catholic | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt-faculty-last-name-ends-with-k | Kelin Mark | 3.13 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt-faculty-last-name-starts-with-g | T.J. Gee | 3.96 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt-local-north-side-closed-restaurants | Condado Tacos | 4.00 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt-student-life-pt-building-years | 2021 | 4.19 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-alumni-alumni-screen-credits | American Pie | 4.00 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-alumni-alumni-screen-credits | America's Next Top Model | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-alumni-arts-and-entertainment-alumni | Micah Johnson | 2.63 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-alumni-ed-carpenter-racing-teams | A. J. Foyt Enterprises | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-alumni-tudor-hall-alumnae | Janet Flanner | 2.55 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-athletics-history-boys-basketball-state-finals-coaches | April McDivitt | 2.00 | deepcut | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-athletics-history-boys-golf-sectional-years | 2019 | 4.10 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-boys-tennis-state-finals-years | 2018 | 4.14 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-individual-state-champions | Katie Martzolf | 3.67 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-individual-state-champions | Hannah Farley | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-athletics-history-state-final-head-coaches | Ed Schilling | 3.83 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-tennis-individual-state-runners-up | Aidan Harris | 3.33 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-athletics-history-tennis-individual-state-runners-up | Danny Rayl | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-history-deep-fredonia-allen-institutions | Shortridge High School | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt2-history-deep-park-school-alumni | Allen W. Clowes | 3.94 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt2-history-deep-park-school-alumni | Richard M. Fairbanks | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-faculty-coordinators-and-managers | Jennifer Gulino | 3.70 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-faculty-grades-1-5-classroom-teachers | Kirsten Edwards | 4.05 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-faculty-grades-1-5-classroom-teachers | Emily DeLaney | 3.09 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-faculty-instructional-assistants | Holly Wood | 3.24 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-faculty-instructional-assistants | Tami Hunt | 2.34 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-faculty-kindergarten-teachers | Stephen Greiner | 3.34 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-faculty-lower-school-staff-not-assistants | Charlie Stewart | 3.10 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-faculty-middle-school-teachers | Drew Bogan | 3.93 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-faculty-specialists-and-officers | Dede Moore | 3.91 | schooler | plankton | no plankton: the highest-scoring answer was promoted |
| pt-pt3-history-board-directors-and-trustees | Ersal Ozdemir | 3.00 | rare | schooler | fewer than two common answers: the next highest-scoring answer was promoted |
| pt-pt3-history-pre-merger-heads | I. Hilda Stewart | 2.00 | deepcut | schooler | fewer than two common answers: the next highest-scoring answer was promoted |

## Hand corrections

32 tiers in 12 questions were changed by hand after the script ran. A sceptical read of the result found them: in most a name that is well known across the school was scored too rare for one prompt, and in three questions the krillion was moved or dropped. They are kept in `src/bank/overlays/97-hand-tiers.json`, which applies last, sets tiers only and gives a reason for every entry. The tables above show the script's result before these changes. `self-check.mjs` expects the hand tier for these answers and leaves them out of the "lower score never has a more common tier" count.

| Question id | Answer | Final score | Tier by script | Tier by hand | Why |
| --- | --- | --- | --- | --- | --- |
| pt-5 | Les McSparrin | 2.00 | deepcut | schooler | Science Department Chair in the faculty directory; plankton or schooler in every other question he is in, deepcut only here. |
| pt-5 | Nisha Padhye | 1.91 | deepcut | rare | Upper School chemistry teacher, schooler or rare in the three name-letter questions she is in; the sceptical read found deepcut too rare here. |
| pt-pt-faculty-last-name-starts-with-g | T.J. Gee | 3.96 | plankton | schooler | Middle School history teacher; the sceptical read ranks Laura Gellin above him for this prompt, so he moves one step down. |
| pt-pt-faculty-last-name-starts-with-g | Laura Gellin | 3.33 | schooler | plankton | Upper School English teacher, schooler in four other questions; the sceptical read makes her the common answer of this seven-name list. |
| pt-pt-faculty-director-in-job-title | Courtney Whitehead | 2.86 | rare | schooler | Director of Athletics in the faculty directory and plankton in eight other questions; rare here was too rare. |
| pt-pt-faculty-director-in-job-title | Nicole Tremblay | 1.41 | deepcut | rare | Theatre Director in the faculty directory, schooler or rare in five other questions; deepcut here was too rare. |
| pt-pt-faculty-director-in-job-title | Mary McGonagle | 1.76 | deepcut | rare | Director of Lower School in the faculty directory and rare or better in every other question; deepcut here was too rare. |
| pt-pt3-faculty-upper-school-teachers | Joseph Fumusa | 2.50 | rare | schooler | Plankton or schooler in every other question he is in, plankton in the history-teacher question; rare only here. |
| pt-24 | Kirsten Edwards | 3.05 | rare | schooler | Volleyball coach in the faculty directory; her final score here (3.05) sat just under the 3.2 cut-off for schooler. |
| pt-24 | Andrew Kiernan | 3.10 | rare | schooler | Schooler in his three other coaching questions; his final score here (3.10) sat just under the 3.2 cut-off. |
| pt-27 | Memorial Day | 2.13 | deepcut | rare | Final score 2.13, just under the 2.2 cut-off for rare; the sceptical read found deepcut too rare for a national holiday. |
| pt-25 | Hilbert Early Education Center | 1.88 | deepcut | rare | Sceptical read: a campus building students know by name; deepcut (final 1.88) was too rare. |
| pt-25 | Foster Hall | 2.13 | deepcut | rare | Sceptical read: a campus building students know by name; final score 2.13 sat just under the 2.2 cut-off for rare. |
| pt-pt3-history-history-page-buildings | Hilbert Early Education Center | 2.00 | krillion | rare | Same building as in pt-25, where it is now rare; the sceptical read found it too well known to be the krillion. |
| pt-pt3-history-history-page-buildings | Gymnasium | 1.67 | deepcut | krillion | Takes the krillion from the Hilbert Early Education Center: lowest-scored remaining answer (final 1.67). |
| pt-indy-places-indianapolis-area-malls | Eastgate Consumer Mall | 1.00 | deepcut | krillion | Lowest-scored answer of the question (final 1.00); takes the krillion from Lafayette Square Mall. |
| pt-indy-places-indianapolis-area-malls | Lafayette Square Mall | 2.00 | krillion | deepcut | Sceptical read: better known than Eastgate Consumer Mall (final 2.00 against 1.00), so it gives up the krillion. |
| pt-colleges-and-academics-ivy-league-schools | Dartmouth College | 2.00 | krillion | deepcut | Sceptical read: no school in a closed set of eight famous names earns 100 points; the question is served without a krillion. |
| pt-colleges-and-academics-ivy-league-schools | University of Pennsylvania | 1.96 | deepcut | rare | Sceptical read: an Ivy League school is not a deepcut for this prompt; one step more common than Dartmouth. |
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

- Step 2 matches by name. 168 things are matched under more than one spelling, and all of them are listed in `report.json` under `entitiesWithSeveralNames`. A short name that means two different things is treated as one: "Penn" the Indiana high school and "Penn" the university share an average, and so do "Washington" the high school and "Washington" the Big Ten university. The effect is limited to one quarter of the final score. Some of the longer groups:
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
node research/rarity/scripts/set-tiers.mjs      # writes 95-rarity.json, the questions list in exclude.json, report.json and this file
npm run bank:build && npm run bank:check
node research/rarity/scripts/self-check.mjs     # checks the built bank against this report
```

The files of the earlier method are kept, unused, in `research/rarity/archive/old-method/`.
