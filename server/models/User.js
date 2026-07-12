const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, minlength: 6 },
  collegeName: { type: String, required: true },
  profileCompleted: { type: Boolean, default: false },
  avatar: { type: String, default: '' },
  
  // Profile data
  skills: [{ type: String }],
  programmingLanguages: [{ type: String }],
  tools: [{ type: String }],
  cgpa: { type: Number, default: 0, min: 0, max: 10 },
  
  projects: [{
    title: String,
    description: String,
    techStack: [String],
    link: String
  }],
  
  internships: [{
    company: String,
    role: String,
    duration: String,
    description: String
  }],
  
  certifications: [{
    name: String,
    issuer: String,
    year: Number
  }],
  
  // Scores
  resumeScore: { type: Number, default: 0 },
  skillScore: { type: Number, default: 0 },
  practiceScore: { type: Number, default: 0 },

  // Self-rated scores used as ML model inputs (0-100 scale).
  // We don't have a way to objectively measure these yet, so students
  // rate themselves 1-10 on the profile page and we scale it up.
  communicationScore: { type: Number, default: 50, min: 0, max: 100 },
  problemSolvingScore: { type: Number, default: 50, min: 0, max: 100 },

  // Result of the KMeans clustering model, recalculated whenever the
  // profile or test scores change
  studentCluster: { type: String, default: 'Average', enum: ['Excellent', 'Good', 'Average'] },
  
  // Roadmap progress
  roadmapProgress: [{
    stream: String,
    completedSteps: [Number],
    startedAt: Date
  }],
  
  // Test history
  testHistory: [{
    topic: String,
    score: Number,
    total: Number,
    date: { type: Date, default: Date.now }
  }],
  
  createdAt: { type: Date, default: Date.now }
});

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Calculate skill score
userSchema.methods.calculateSkillScore = function() {
  const totalSkills = this.skills.length + this.programmingLanguages.length + this.tools.length;
  const projectBonus = this.projects.length * 5;
  const internshipBonus = this.internships.length * 10;
  const certBonus = this.certifications.length * 3;
  return Math.min(100, totalSkills * 2 + projectBonus + internshipBonus + certBonus);
};

// Average % score for a given practice topic (dsa/sql/aptitude/python/java),
// falling back to a profile-based estimate if the student hasn't attempted
// any tests for that topic yet. These feed straight into the placement
// ML model as dsa_score / sql_score / aptitude_score / programming_skills.
userSchema.methods.getTopicScore = function(topic, fallback) {
  const attempts = this.testHistory.filter(t => t.topic === topic);
  if (attempts.length === 0) return fallback;
  const avg = attempts.reduce((sum, t) => sum + (t.score / t.total) * 100, 0) / attempts.length;
  return Math.round(avg);
};

userSchema.methods.getMLFeatures = function() {
  const allSkills = this.skills.length + this.programmingLanguages.length + this.tools.length;
  const programmingFallback = Math.min(100, allSkills * 6);
  const programmingAvg = Math.round(
    ((this.getTopicScore('python', programmingFallback) + this.getTopicScore('java', programmingFallback)) / 2)
  );

  return {
    cgpa: this.cgpa,
    dsaScore: this.getTopicScore('dsa', 50),
    resumeScore: this.resumeScore || 50,
    projects: this.projects,
    certifications: this.certifications,
    communicationScore: this.communicationScore,
    programmingSkills: programmingAvg,
    sqlScore: this.getTopicScore('sql', 50),
    problemSolving: this.problemSolvingScore,
    aptitudeScore: this.getTopicScore('aptitude', 50),
    skills: this.skills,
    programmingLanguages: this.programmingLanguages,
    tools: this.tools
  };
};

module.exports = mongoose.model('User', userSchema);
