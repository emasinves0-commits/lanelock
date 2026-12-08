// lane-call.js — THE CALL: declare your lane out loud, and pay for it.
//
// The final-round twist on LANELOCK's lane-read heart. Before an attack
// you may CALL a lane — Q / R / E, or the lane's button — announcing to
// the whole ground which corridor you will strike through. A call is a
// public promise, and it cuts both ways:
//
//   HONOURED — score or create the shot through the called lane and the
//   crowd pays double: momentum surges and the gate adds a call bonus.
//   BROKEN — attack anywhere else, lose the ball, or let the call
//   expire, and the bluff is read: the called lane's read jumps, because
//   you told them where to look and then flinched.
//
// While a call stands, the opponent has HEARD it: the called lane's
// read climbs 3× faster and their defenders rotate toward it. The call
// that pays you is the call that teaches them — the self-betraying
// twist, sharpened: now you can betray yourself on purpose, for money.

import { clamp } from './lane-read-model.js';

export const CALL_SECONDS = 14;      // real seconds a call stands
export const CALL_READ_MULT = 3;     // read climbs 3× faster once heard
export const CALL_GATE_BONUS = 700;  // gate money per honoured call
export const CALL_MOMENTUM = 14;     // crowd surge per honoured call
export const CALL_BROKEN_READ = 6;   // read jump when a call is broken

export function makeCallState() {
  return {
    lane: null,        // 'LEFT' | 'CENTRE' | 'RIGHT' | null
    secondsLeft: 0,
    made: 0,
    honoured: 0,
    broken: 0,
    gateBonus: 0,
    lastResult: null,  // 'HONOURED' | 'BROKEN' | 'EXPIRED'
    lastLane: null,
    flash: 0,          // banner timer for the latest settlement
  };
}

// Place (or replace) the call. Calling a lane you have already been
// read on is legal — and usually a donation.
export function placeCall(call, laneName) {
  call.lane = laneName;
  call.secondsLeft = CALL_SECONDS;
  call.made += 1;
  call.lastResult = null;
  call.flash = 2.2;
  return call;
}

// Settle the standing call against what actually happened.
// outcome: 'GOAL' | 'SHOT' | 'LOST' — with the lane the event came from.
// Returns the settlement record, or null when no call stands.
export function settleCall(call, outcome, eventLane, lanes, crowd) {
  if (!call.lane) return null;
  const called = call.lane;
  call.lane = null;
  call.secondsLeft = 0;
  call.lastLane = called;
  call.flash = 3.0;
  if ((outcome === 'GOAL' || outcome === 'SHOT') && eventLane === called) {
    call.honoured += 1;
    call.lastResult = 'HONOURED';
    const bonus = outcome === 'GOAL' ? CALL_GATE_BONUS : Math.round(CALL_GATE_BONUS / 2);
    call.gateBonus += bonus;
    return { result: 'HONOURED', lane: called, bonus, crowdAfter: clamp(crowd + CALL_MOMENTUM, 0, 100) };
  }
  call.broken += 1;
  call.lastResult = 'BROKEN';
  lanes[called].read = clamp(lanes[called].read + CALL_BROKEN_READ, 0, 99);
  return { result: 'BROKEN', lane: called, bonus: 0, crowdAfter: crowd };
}

// Tick the call clock. An expired call is a broken promise: they heard
// it, watched you stall, and read the lane anyway.
export function tickCall(call, dt, lanes) {
  if (call.flash > 0) call.flash = Math.max(0, call.flash - dt);
  if (!call.lane) return null;
  call.secondsLeft -= dt;
  if (call.secondsLeft > 0) return null;
  const called = call.lane;
  call.lane = null;
  call.broken += 1;
  call.lastResult = 'EXPIRED';
  call.lastLane = called;
  call.flash = 3.0;
  lanes[called].read = clamp(lanes[called].read + CALL_BROKEN_READ, 0, 99);
  return { result: 'EXPIRED', lane: called, bonus: 0 };
}

// The read pressure multiplier for a lane right now: the called lane
// is being watched, so every touch teaches it 3× faster.
export function callReadMult(call, laneName) {
  return call.lane === laneName ? CALL_READ_MULT : 1;
}

export function callSummary(call) {
  return `CALLS ${call.honoured}/${call.made} HONOURED · +$${call.gateBonus.toLocaleString('en-US')} GATE`;
}
