"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_handbook_documents.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_admission_application_check.py",
    "tests/test_workflow_steps_advising_appointment_brief.py",
    "tests/test_workflow_steps_applicant_enquiry_reply.py",
    "tests/test_workflow_steps_attendance_exception_review.py",
    "tests/test_workflow_steps_course_evaluation_summary.py",
    "tests/test_workflow_steps_exam_adjustment_arrangements.py",
    "tests/test_workflow_steps_exam_board_marks_readiness.py",
    "tests/test_workflow_steps_exam_clash_capacity_check.py",
    "tests/test_workflow_steps_extension_request_review.py",
    "tests/test_workflow_steps_fee_account_review.py",
    "tests/test_workflow_steps_graduation_requirements_audit.py",
    "tests/test_workflow_steps_grant_budget_check.py",
    "tests/test_workflow_steps_integrity_case_preparation.py",
    "tests/test_workflow_steps_interruption_request_check.py",
    "tests/test_workflow_steps_module_registration_prerequisite_check.py",
    "tests/test_workflow_steps_offer_conditions_results_check.py",
    "tests/test_workflow_steps_programme_monitoring_pack.py",
    "tests/test_workflow_steps_research_literature_map.py",
    "tests/test_workflow_steps_research_proposal_costing.py",
    "tests/test_workflow_steps_safeguarding_concern_triage.py",
    "tests/test_workflow_steps_scholarship_eligibility_assessment.py",
    "tests/test_workflow_steps_sponsored_student_reporting.py",
    "tests/test_workflow_steps_student_data_return_check.py",
    "tests/test_workflow_steps_student_finance_enquiry_reply.py",
    "tests/test_workflow_steps_student_outcomes_threshold.py",
    "tests/test_workflow_steps_timetable_clash_review.py",
    "tests/test_workflow_steps_transcript_grade_entry_check.py",
    "tests/test_workflow_steps_transfer_credit_evaluation.py",
    "tests/test_workflow_steps_withdrawal_fee_liability.py",
    "tests/test_workflow_steps_workload_allocation_check.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_model_agent_has_its_instructions_and_holds_only_operations_the_folder_needs",
        "test_a_model_led_agent_is_a_workflow_with_agent_steps_and_sample_data",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
