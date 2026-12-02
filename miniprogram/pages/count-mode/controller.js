const { getExerciseViewById } = require('../../utils/exercise-view');
module.exports = {
  data: { exercise: null, modes: [] },
  onLoad(options) {
    const exercise = getExerciseViewById(options && options.exerciseId);
    if (!exercise) return;
    const purpose = ['plan', 'assessment'].includes(options.purpose) ? options.purpose : 'free';
    const modes = exercise.isTimed ? [{ id: 'timer', label: '计时器', detail: '按秒计时，无需传感器' }] : [
      { id: 'touch', label: '触屏 / 手动', detail: '无需传感器，支持手动纠错' },
      exercise.sensor === 'optical' ? { id: 'optical', label: '光学 + 触屏', detail: '将手机放稳，前置摄像头朝上。光线变化时可用触屏补数。' } : exercise.sensor === 'motion' ? { id: 'motion', label: '加速度 + 触屏', detail: '把手机固定在胸前，在起始姿势保持静止，等待校准完成。' } : { id: 'gyro', label: '陀螺仪 + 触屏', detail: '把手机竖向固定在胸前或上身，保持静止，等待校准完成。' }
    ];
    this.setData({ exercise, modes: modes.map((mode) => Object.assign({}, mode, { url: '/pages/training/index?exerciseId=' + exercise.id + '&purpose=' + purpose + '&mode=' + mode.id })) });
  }
};
