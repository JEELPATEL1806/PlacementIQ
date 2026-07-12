const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const mlClient = require('../utils/mlClient');
const multer = require('multer');

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// The actual 0-100 score comes from the trained Random Forest Regressor
// in the ML service (Model 2). Everything below just turns the raw text
// into human-readable feedback (strengths/weak points/suggestions) to
// show alongside that score - this part doesn't need to be "predicted",
// it's just presentation copy.
const buildResumeFeedback = (text, studentProfile) => {
  const lowerText = text.toLowerCase();
  const strengths = [];
  const weakPoints = [];
  const suggestions = [];
  const missingKeywords = [];

  const sections = {
    'education': ['education', 'academic', 'degree', 'university', 'college', 'cgpa', 'gpa'],
    'experience': ['experience', 'internship', 'work history', 'employment', 'job'],
    'skills': ['skills', 'technical skills', 'programming', 'technologies'],
    'projects': ['projects', 'personal projects', 'academic projects'],
    'certifications': ['certification', 'certificate', 'certified', 'course'],
    'contact': ['email', 'phone', 'linkedin', 'github', 'contact']
  };

  Object.entries(sections).forEach(([section, keywords]) => {
    if (keywords.some(kw => lowerText.includes(kw))) {
      strengths.push(`${section.charAt(0).toUpperCase() + section.slice(1)} section present`);
    } else {
      weakPoints.push(`Missing ${section} section`);
      suggestions.push(`Add a dedicated ${section} section`);
      missingKeywords.push(section);
    }
  });

  const numberPattern = /\d+(%|years?|months?|projects?|students?|members?|users?|k\+?|\+)/gi;
  const numbers = text.match(numberPattern) || [];
  if (numbers.length >= 5) strengths.push('Good use of quantified achievements');
  else if (numbers.length >= 2) suggestions.push('Add more quantified achievements (numbers, percentages, metrics)');
  else {
    weakPoints.push('Lack of quantified achievements');
    suggestions.push('Quantify your achievements with numbers and metrics');
  }

  const actionVerbs = ['developed', 'built', 'created', 'designed', 'implemented', 'led', 'managed',
    'improved', 'optimized', 'deployed', 'architected', 'engineered', 'collaborated', 'delivered'];
  const foundVerbs = actionVerbs.filter(v => lowerText.includes(v));
  if (foundVerbs.length >= 5) strengths.push('Strong use of action verbs');
  else suggestions.push('Use more strong action verbs (developed, built, implemented, etc.)');

  const techKeywords = ['javascript', 'python', 'java', 'react', 'node', 'sql', 'git', 'docker',
    'aws', 'machine learning', 'deep learning', 'api', 'mongodb', 'html', 'css', 'typescript'];
  const foundTech = techKeywords.filter(kw => lowerText.includes(kw));
  if (foundTech.length >= 6) strengths.push('Good technical keyword density');
  else {
    weakPoints.push('Low technical keyword density');
    suggestions.push('Add more relevant technical keywords and technologies');
  }

  const wordCount = text.split(/\s+/).length;
  if (wordCount >= 300 && wordCount <= 700) strengths.push('Appropriate resume length');
  else if (wordCount < 200) {
    weakPoints.push('Resume is too short');
    suggestions.push('Expand your resume with more details about projects and experiences');
  } else {
    suggestions.push('Consider condensing your resume to 1 page');
  }

  const links = ['github', 'linkedin', 'portfolio', 'behance', 'stackoverflow'];
  const foundLinks = links.filter(l => lowerText.includes(l));
  if (foundLinks.length >= 2) strengths.push('Professional online presence links included');
  else suggestions.push('Add GitHub and LinkedIn profile links');

  if (studentProfile) {
    const profileSkills = [...(studentProfile.skills || []), ...(studentProfile.programmingLanguages || [])];
    const skillsInResume = profileSkills.filter(s => lowerText.includes(s.toLowerCase()));
    if (profileSkills.length > 0 && skillsInResume.length > profileSkills.length * 0.7) {
      strengths.push('Resume aligns well with your profile skills');
    }
  }

  return {
    strengths: strengths.slice(0, 4),
    weakPoints: weakPoints.slice(0, 4),
    suggestions: suggestions.slice(0, 5),
    missingKeywords: [...new Set([...missingKeywords,
      ...(foundTech.length < 5 ? ['More tech keywords needed'] : [])])]
  };
};

const scoreResumeWithML = async (text, studentProfile) => {
  const { data } = await mlClient.post('/score/resume', { text });
  const feedback = buildResumeFeedback(text, studentProfile);

  return {
    score: data.total_score,
    grade: data.grade,
    ...feedback
  };
};

// Analyze resume (with file upload)
router.post('/analyze', auth, upload.single('resume'), async (req, res) => {
  try {
    const student = await User.findById(req.user._id);
    let resumeText = '';

    if (req.file) {
      try {
        const pdfParse = require('pdf-parse');
        const data = await pdfParse(req.file.buffer);
        resumeText = data.text;
      } catch (e) {
        resumeText = req.body.resumeText || 'Sample resume text';
      }
    } else if (req.body.resumeText) {
      resumeText = req.body.resumeText;
    } else {
      return res.status(400).json({ message: 'Please upload a resume file or provide text' });
    }

    const result = await scoreResumeWithML(resumeText, student);

    student.resumeScore = result.score;
    await student.save();

    res.json({
      ...result,
      studentName: student.name,
      analyzedAt: new Date().toISOString()
    });
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      return res.status(503).json({ message: 'ML service is not running. Start ml-service/app.py' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// Get resume score without upload (based on profile)
router.get('/score', auth, async (req, res) => {
  try {
    const student = await User.findById(req.user._id);

    const profileText = `
      ${student.name} ${student.email}
      Education: ${student.collegeName} CGPA: ${student.cgpa}
      Skills: ${student.skills.join(', ')}
      Programming Languages: ${student.programmingLanguages.join(', ')}
      Tools: ${student.tools.join(', ')}
      Projects: ${student.projects.map(p => `${p.title}: ${p.description}`).join('. ')}
      Internships: ${student.internships.map(i => `${i.role} at ${i.company} for ${i.duration}`).join('. ')}
      Certifications: ${student.certifications.map(c => c.name).join(', ')}
      GitHub LinkedIn Portfolio
    `;

    const result = await scoreResumeWithML(profileText, student);
    student.resumeScore = result.score;
    await student.save();

    res.json(result);
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      return res.status(503).json({ message: 'ML service is not running. Start ml-service/app.py' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
