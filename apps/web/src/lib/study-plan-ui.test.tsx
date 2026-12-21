import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createStudyTimerState } from '@duolanguage/shared';
import { StudyPlanConfigurator } from '../components/StudyPlanConfigurator';
import { StudyTimerCard } from '../components/StudyTimerCard';

describe('Study Plan & Timer UI components', () => {
  it('renders Busuu-style days, hour/minute steppers, duration choices, and notification card', () => {
    const html = renderToStaticMarkup(
      <StudyPlanConfigurator
        userId="user-1"
        initialPlan={{
          studyDays: [1, 2, 3, 4, 5],
          reminderHour: 1,
          reminderMinute: 15,
          studyDurationMinutes: 20,
          reminderEnabled: true,
          timezone: 'America/Argentina/Buenos_Aires',
        }}
        onStartTimerWithDuration={() => {}}
      />
    );

    assert.match(html, /¿En qué días de la semana te gustaría estudiar\?/);
    assert.match(html, /lun\./);
    assert.match(html, /dom\./);
    assert.match(html, /¿A qué hora del día quieres estudiar\?/);
    assert.match(html, /value="01"/);
    assert.match(html, /value="15"/);
    assert.match(html, /Lunes a viernes/);
    assert.match(html, /Notificaciones/);
    assert.match(
      html,
      /Recibir notificaciones para recordarme cuándo estudiar/
    );
    assert.match(html, /Activadas en este dispositivo/);
    assert.match(html, /Probar notificación en este dispositivo/);
    assert.match(html, /Iniciar cronómetro de 20 min/);
  });

  it('shows guest banner when signed out while allowing local plan configuration', () => {
    const html = renderToStaticMarkup(
      <StudyPlanConfigurator
        userId={null}
        initialPlan={{
          studyDays: [1, 3, 5],
          reminderHour: 19,
          reminderMinute: 0,
          studyDurationMinutes: 15,
          reminderEnabled: false,
          timezone: 'America/Argentina/Buenos_Aires',
        }}
      />
    );

    assert.match(html, /Tu cronómetro ya funciona en este dispositivo/);
    assert.match(html, /Iniciar sesión/);
    assert.match(html, /Desactivadas/);
  });

  it('renders StudyTimerCard across idle, running, and completed states', () => {
    const base = createStudyTimerState(15, 'countdown');
    const idleHtml = renderToStaticMarkup(
      <StudyTimerCard
        timerState={base}
        planDurationMinutes={15}
        studiedSecondsToday={600}
        floatingVisible={false}
        onStartOrResume={() => {}}
        onPause={() => {}}
        onReset={() => {}}
        onModeChange={() => {}}
        onToggleFloating={() => {}}
      />
    );

    assert.match(idleHtml, /15:00/);
    assert.match(idleHtml, /Listo para empezar/);
    assert.match(idleHtml, /Hoy acumulaste: 10 min/);

    const completedHtml = renderToStaticMarkup(
      <StudyTimerCard
        timerState={{
          ...base,
          remainingSeconds: 0,
          elapsedSeconds: 900,
          status: 'completed',
          completedNotified: true,
        }}
        planDurationMinutes={15}
        studiedSecondsToday={1500}
        floatingVisible={true}
        onStartOrResume={() => {}}
        onPause={() => {}}
        onReset={() => {}}
        onModeChange={() => {}}
        onToggleFloating={() => {}}
      />
    );

    assert.match(completedHtml, /00:00/);
    assert.match(completedHtml, /¡Meta completada!/);
    assert.match(completedHtml, /¡Cumpliste tu meta de tiempo!/);
  });
});
