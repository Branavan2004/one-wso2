// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import { useState } from "react";
import { Alert, Box, Button, FormControl, FormControlLabel, Radio, RadioGroup, Stack, Typography } from "@wso2/oxygen-ui";
import type { QuizQuestion } from "../blockShapes";
import { PartSources } from "../SourceLinks";

/** A knowledge check: answer every question, check, and see why each right answer is right. */
export default function QuizBlockView({ questions, passMark, id }: { questions: QuizQuestion[]; passMark: number; id: string }) {
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null));
  const [checked, setChecked] = useState(false);
  const right = questions.filter((q, i) => picked[i] === q.answer).length;
  const answered = picked.every((p) => p !== null);
  const reset = () => {
    setPicked(questions.map(() => null));
    setChecked(false);
  };
  return (
    <Stack spacing={2.5}>
      {questions.map((q, i) => {
        const done = checked;
        const good = picked[i] === q.answer;
        return (
          <FormControl key={i} component="fieldset" sx={{ display: "grid", gap: 0.75 }}>
            <Typography component="legend" sx={{ fontWeight: 700, mb: 0.5, overflowWrap: "anywhere" }}>{i + 1}. {q.q}</Typography>
            <RadioGroup name={`${id}-q${i}`} value={picked[i] === null ? "" : String(picked[i])} onChange={(_, v) => setPicked((p) => p.map((x, j) => (j === i ? Number(v) : x)))}>
              {q.options.map((o, k) => <FormControlLabel key={k} value={String(k)} disabled={done} control={<Radio size="small" />} label={o} sx={{ overflowWrap: "anywhere" }} />)}
            </RadioGroup>
            {done && (
              <Box role="status" sx={{ mt: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: good ? "success.main" : "error.main" }}>{good ? "Right." : `Not quite. The answer is: ${q.options[q.answer]}`}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{q.why}</Typography>
              </Box>
            )}
            <PartSources numbers={q.sources} />
          </FormControl>
        );
      })}
      {checked ? (
        <Alert severity={right >= passMark ? "success" : "warning"} action={<Button color="inherit" size="small" onClick={reset}>Try again</Button>}>
          You got {right} of {questions.length} right. {right >= passMark ? "You passed." : `You need ${passMark} to pass.`}
        </Alert>
      ) : (
        <Box><Button variant="contained" disabled={!answered} onClick={() => setChecked(true)}>Check my answers</Button></Box>
      )}
    </Stack>
  );
}
