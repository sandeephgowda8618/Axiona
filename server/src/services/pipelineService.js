const pipelineDB = require('./pipelineDatabase');
const ragClient = require('./ragClient');

const DEFAULT_HOURS_PER_WEEK = 10;

// Used when the AI service is down, so the roadmap wizard still opens.
const fallbackQuestions = (domain) => [
  {
    question_id: 'q1',
    question_text: `What is your current experience with ${domain}?`,
    question_type: 'multiple_choice',
    options: ['None yet', 'Some basics', 'Completed a course', 'Used it in projects'],
    category: 'experience_level'
  },
  {
    question_id: 'q2',
    question_text: `Which ${domain} topics do you most want to learn?`,
    question_type: 'open_ended',
    category: 'goals'
  },
  {
    question_id: 'q3',
    question_text: 'How many hours per week can you study?',
    question_type: 'multiple_choice',
    options: ['1-5 hours', '5-10 hours', '10-20 hours', '20+ hours'],
    category: 'time_commitment'
  },
  {
    question_id: 'q4',
    question_text: 'How do you prefer to learn?',
    question_type: 'multiple_choice',
    options: ['Video tutorials', 'Reading', 'Hands-on projects', 'Practice questions'],
    category: 'learning_preference'
  }
];

class PipelineService {
  async generateInterviewQuestions(domain, experienceLevel) {
    try {
      const { questions } = await ragClient.interviewQuestions({ domain, experience_level: experienceLevel });
      if (questions.length > 0) return questions;
    } catch (error) {
      console.warn('Interview questions unavailable, using fallback:', error.message);
    }
    return fallbackQuestions(domain);
  }

  /** Generate a roadmap from the student's real answers and save it. */
  async generateRoadmapFromAnswers(userId, userAnswers, domain, experienceLevel, options = {}) {
    const subject = domain || 'Computer Science';
    const learningGoal = options.learningGoal || `Master ${subject}`;
    const hoursPerWeek = Number(options.hoursPerWeek) || DEFAULT_HOURS_PER_WEEK;
    const answers = (userAnswers || []).map(item => ({
      question_id: String(item.question_id ?? item.questionId),
      question: item.question || null,
      answer: Array.isArray(item.answer) ? item.answer.join(', ') : String(item.answer)
    }));

    const generated = await ragClient.roadmap({
      learning_goal: learningGoal,
      subject,
      experience_level: experienceLevel || 'beginner',
      hours_per_week: hoursPerWeek,
      answers
    });

    const totalHours = generated.analytics?.total_estimated_hours;
    const now = new Date().toISOString();
    const roadmap = {
      user_id: userId,
      learning_goal: learningGoal,
      experience_level: experienceLevel || 'beginner',
      hours_per_week: hoursPerWeek,
      timeline: totalHours ? `${Math.ceil(totalHours / hoursPerWeek)} weeks` : null,
      user_answers: answers,
      generated_roadmap: generated,
      generation_method: 'pipeline',
      created_at: now,
      last_updated: now,
      completion_percentage: 0
    };
    await pipelineDB.saveRoadmap(roadmap);
    return roadmap;
  }

  getUserRoadmap(userId) {
    return pipelineDB.getRoadmapByUserId(userId);
  }

  updateRoadmapProgress(userId, progressData) {
    return pipelineDB.updateRoadmapProgress(userId, progressData);
  }

  async getStatus() {
    const [pipeline, database] = await Promise.all([
      ragClient.health().catch(error => ({ status: 'error', message: error.message })),
      pipelineDB.healthCheck()
    ]);
    const healthy = pipeline.status === 'ok' && database.status === 'healthy';
    return { pipeline, database, overall_status: healthy ? 'healthy' : 'unhealthy' };
  }
}

module.exports = new PipelineService();
