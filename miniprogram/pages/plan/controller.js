const { getExerciseViewById } = require('../../utils/exercise-view');
const { TrainingStore } = require('../../services/training-store');
const { dateLabel } = require('../../utils/time');
const { getSession } = require('../../services/session-runtime');
module.exports = {
  data: { exercise: null, plan: null, nextTime: '', assessmentUrl: '', startUrl: '', message: '', resumeUrl: '', openingFreeTraining: false },
  onLoad(options) { this.setData({ exercise: getExerciseViewById(options && options.exerciseId) }); },
  onShow() {
    if (!this.data.exercise) return;
    const store = new TrainingStore(wx); const plan = store.plan(this.data.exercise.id, Date.now());
    const active = getSession();
    this.setData({ plan, nextTime: plan.nextTrainAt ? dateLabel(plan.nextTrainAt) : '', assessmentUrl: this.data.exercise.assessmentUrl,
      startUrl: '/pages/count-mode/index?purpose=plan&exerciseId=' + this.data.exercise.id, message: store.warning,
      resumeUrl: active && active.state !== 'finished' ? '/pages/' + (['rest', 'ready'].includes(active.state) || (active.state === 'paused' && ['rest', 'ready'].includes(active.pausedFrom)) ? 'rest' : 'training') + '/index?exerciseId=' + active.exerciseId + '&sessionId=' + active.id : '' });
  },
  openFreeTraining() {
    const { exercise, resumeUrl, openingFreeTraining } = this.data;
    if (!exercise || resumeUrl || openingFreeTraining) return;
    const active = getSession();
    if (active && active.state !== 'finished') {
      this.onShow();
      return;
    }

    this.setData({ openingFreeTraining: true, message: '' });
    wx.redirectTo({
      url: exercise.freeUrl,
      fail: (error) => {
        console.warn('Free training navigation failed', error && error.errMsg);
        this.setData({ openingFreeTraining: false, message: '无法打开训练页，请再次点击自由训练。' });
      }
    });
  }
};
