import { useCallback, useEffect, useState } from 'react';
import {
  crossTrainingUnset,
  demoCrossTraining,
  loadCrossTraining,
  writeCrossTraining,
  type CrossTrainingLog,
} from '../../lib/crossTraining';
import { notifyStudentJournal, studentDemoIsolated, studentDemoRequested, subscribeStudentJournal } from '../../lib/studentDemo';
import { todayIso } from '../../lib/studentEdition';

function readLog(): CrossTrainingLog {
  // Fictional sample sessions appear only under the Student Edition demo flags, and only until something is saved.
  const demo = studentDemoIsolated() || studentDemoRequested();
  if (demo && crossTrainingUnset(localStorage)) return demoCrossTraining(todayIso());
  return loadCrossTraining(localStorage);
}

/** The cross-training log on this device. Separate from the student file: it never touches the journal or mat hours. */
export function useCrossTraining() {
  const [log, setLog] = useState<CrossTrainingLog>(readLog);
  const commit = useCallback((next: CrossTrainingLog) => {
    const saved = writeCrossTraining(localStorage, next, studentDemoIsolated());
    setLog(saved);
    // Other views of the log on this page (calendar label, sheet zone) re-read it.
    notifyStudentJournal();
    return saved;
  }, []);
  useEffect(() => subscribeStudentJournal(() => setLog(readLog())), []);
  return { log, commit };
}
