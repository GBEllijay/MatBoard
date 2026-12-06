import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';

/**
 * Round-timer how-to. It used to sit on the clock. It lives in Instructions
 * so the digits stay clear. Each build lists the controls it actually has:
 * spoken commands on the web, and Siri shortcuts in the app.
 */
export function RoundTimerInstructions() {
  if (IOS_WHITE_BUNDLE) {
    return (
      <section className="instructions__block" aria-label="Round timer">
        <h3>Round timer</h3>
        <h4>Gestures</h4>
        <ul>
          <li>Tap the clock to start or pause.</li>
          <li>Hold the clock for 3 seconds to reset this period.</li>
          <li>Turn sideways to enlarge the clock.</li>
          <li>Hold the round line for 3 seconds to reset the session.</li>
          <li>Tap anywhere else for options.</li>
        </ul>
        <h4>Skip rest</h4>
        <ul>
          <li>During rest, Skip rest starts the next work round.</li>
        </ul>
        <h4>Siri</h4>
        <p>
          Ask Siri. The phrases register after the app is opened once. The name can be Advantage,
          Advantage Timer, Advantage Scoreboard, or Advantage BJJ Scoreboard.
        </p>
        <ul>
          <li>Start Advantage</li>
          <li>Pause Advantage</li>
          <li>Resume Advantage</li>
          <li>Reset Advantage</li>
          <li>Stop Advantage</li>
          <li>Next round on Advantage</li>
          <li>Skip rest on Advantage</li>
        </ul>
        <p>
          Stop pauses a running round. During rest, Next round and Skip rest start the next work
          round. During a work round, they leave the clock.
        </p>
      </section>
    );
  }

  return (
    <section className="instructions__block" aria-label="Round timer">
      <h3>Round timer</h3>
      <h4>Gestures</h4>
      <ul>
        <li>Tap the clock to start or pause.</li>
        <li>Hold the clock for 3 seconds to reset this period.</li>
        <li>Tap the round line for fullscreen.</li>
        <li>Hold the round line for 3 seconds to reset the session.</li>
        <li>Tap anywhere else for options.</li>
      </ul>
      <h4>Skip rest</h4>
      <ul>
        <li>During rest, Skip rest starts the next work round.</li>
      </ul>
      <h4>Voice commands</h4>
      <p>Turn on voice commands, then say:</p>
      <ul>
        <li>Advantage, start</li>
        <li>Advantage, stop</li>
        <li>Advantage, pause</li>
        <li>Advantage, resume</li>
        <li>Advantage, reset</li>
        <li>Advantage, next round</li>
      </ul>
      <p>
        Start and resume start the clock when it is paused. Stop and pause pause it when it is
        running. Reset restores this period. Next round ends the period on screen: a work round
        goes on to rest, and rest starts the next work round.
      </p>
    </section>
  );
}
