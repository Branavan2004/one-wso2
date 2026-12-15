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

import type { FormDefinition, FormQuestion, FormSection } from "../api/leadership360Types";
import type { SelfReviewAnswers } from "../api/selfReviewTypes";
import { isEmptyHtml, paragraphsToHtml } from "./parComment";
import { DEFAULT_TEXT_MAX_LENGTH, isTextRefused, textLimitNotice, type TextLimitNotice } from "./textLimit";

// Answers are written in the rich-text editor, so they're HTML, which starts with one of the editor's blocks. An
// answer saved before then is plain text: it's shown, and edited, as one paragraph per line.
const HTML_ANSWER = /^\s*<(p|ol|ul|h[1-6]|blockquote|pre)[\s>]/i;

/** An answer as rich-text HTML (not yet sanitized). HTML is passed through as it is, so the editor gets back
 * exactly what it sent out. */
export function answerHtml(value: string | null | undefined): string {
  const answer = value ?? "";
  return HTML_ANSWER.test(answer) ? answer : paragraphsToHtml(answer);
}

/** An answer for a read-only view or the PDF, which decode entities before sanitizing (sanitizeParHtml): it is
 * escaped once more, so that decoding gives back what was stored, and text such as "<b>" shows as it was written,
 * whether it was typed in the editor or before it. */
export function answerViewHtml(value: string | null | undefined): string {
  return answerHtml(value).replace(/&/g, "&amp;");
}

export function isQuestionAnswered(question: FormQuestion, answers: SelfReviewAnswers): boolean {
  const value = answers[question.id];
  return typeof value === "string" && !isEmptyHtml(answerHtml(value));
}

/** What to say under an answer about its length (textLimitNotice), against its question's limit: from the start. */
export function answerLimitNotice(question: FormQuestion, answers: SelfReviewAnswers): TextLimitNotice {
  const value = answers[question.id];
  return textLimitNotice(typeof value === "string" ? value : "", question.maxLength ?? DEFAULT_TEXT_MAX_LENGTH);
}

/** Whether the backend would refuse an answer as it is: over its limit, or with too much formatting. An unanswered one
 * (only spaces or markup) isn't saved, so it's never refused. */
function isAnswerRefused(question: FormQuestion, answers: SelfReviewAnswers): boolean {
  const value = answers[question.id];
  return (
    typeof value === "string" &&
    isQuestionAnswered(question, answers) &&
    isTextRefused(value, question.maxLength ?? DEFAULT_TEXT_MAX_LENGTH)
  );
}

/** Whether any answer would be refused, so nothing saves until it's fixed. */
export function anyAnswerOverLimit(definition: FormDefinition, answers: SelfReviewAnswers): boolean {
  return definition.sections.some((s) => s.questions.some((q) => isAnswerRefused(q, answers)));
}

export function isSectionAnswered(section: FormSection, answers: SelfReviewAnswers): boolean {
  return section.questions.some((q) => isQuestionAnswered(q, answers));
}

// What still stops the employee sharing: required sections left empty, and answers the backend would refuse. Each
// entry names the section, for the message.
export function shareBlockers(definition: FormDefinition, answers: SelfReviewAnswers): string[] {
  const blockers: string[] = [];
  for (const section of definition.sections) {
    for (const q of section.questions) {
      const answered = isQuestionAnswered(q, answers);
      const limit = answered ? answerLimitNotice(q, answers).kind : undefined;
      if (q.required && !answered) blockers.push(`${section.title} is empty`);
      else if (limit === "tooLong") blockers.push(`${section.title} is too long`);
      else if (limit === "tooMuchFormatting") blockers.push(`${section.title} has too much formatting`);
    }
  }
  return blockers;
}

// What gets saved: the answers that have some text.
export function answersToSave(definition: FormDefinition, answers: SelfReviewAnswers): SelfReviewAnswers {
  const saved: SelfReviewAnswers = {};
  for (const section of definition.sections) {
    for (const q of section.questions) {
      if (isQuestionAnswered(q, answers)) saved[q.id] = answers[q.id];
    }
  }
  return saved;
}
